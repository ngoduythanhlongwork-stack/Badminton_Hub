//go:build integration

package notifications

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/outbox"
	"badmintonhub/internal/platform/testdb"
)

type fakeDirectory struct{ email string }

func (f fakeDirectory) EmailForAccount(context.Context, string) (string, error) { return f.email, nil }

type failingSender struct {
	err  error
	sent int
}

func (f *failingSender) Send(context.Context, EmailMessage) error { f.sent++; return f.err }

func notificationIntegrationService(t *testing.T, now time.Time, sender EmailSender) *Service {
	t.Helper()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Catalog())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(context.Background()); err != nil {
		t.Fatal(err)
	}
	service, err := NewService(pool, fakeDirectory{email: "player@example.com"}, sender, clock.Fixed{Time: now}, nil)
	if err != nil {
		t.Fatal(err)
	}
	return service
}

func TestEventRedeliveryCreatesOneObligationPerChannelAndReadIsIdempotent(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	sender := &CaptureEmailSender{}
	service := notificationIntegrationService(t, now, sender)
	payload, _ := json.Marshal(map[string]any{"eventId": "receipt-1", "kind": "RECEIPT_ACKNOWLEDGED", "recipientId": "10000000-0000-4000-8000-000000000001", "matchId": "20000000-0000-4000-8000-000000000001", "occurredAt": now})
	handler := service.PaymentEventHandler()
	if err := handler(context.Background(), outbox.Message{ID: "message-1", Payload: payload}); err != nil {
		t.Fatal(err)
	}
	if err := handler(context.Background(), outbox.Message{ID: "message-1", Payload: payload}); err != nil {
		t.Fatal(err)
	}
	var count int
	if err := service.pool.QueryRow(context.Background(), `SELECT count(*) FROM notifications.notifications WHERE source_event_id='receipt-1'`).Scan(&count); err != nil || count != 2 {
		t.Fatalf("count=%d error=%v", count, err)
	}
	page, err := service.List(context.Background(), "10000000-0000-4000-8000-000000000001", 20, "")
	items := page.Items
	if err != nil || len(items) != 1 {
		t.Fatalf("items=%+v error=%v", items, err)
	}
	first, err := service.MarkRead(context.Background(), items[0].RecipientID, items[0].ID)
	if err != nil || first.ReadAt == nil {
		t.Fatalf("first=%+v error=%v", first, err)
	}
	second, err := service.MarkRead(context.Background(), items[0].RecipientID, items[0].ID)
	if err != nil || !second.ReadAt.Equal(*first.ReadAt) {
		t.Fatalf("second=%+v error=%v", second, err)
	}
}

func TestEmailFailureRetriesThreeTimesWithoutChangingInAppOutcome(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	sender := &failingSender{err: errors.New("mail unavailable")}
	service := notificationIntegrationService(t, now, sender)
	payload, _ := json.Marshal(map[string]any{"eventId": "transfer-1", "kind": "TRANSFER_REPORTED", "recipientId": "30000000-0000-4000-8000-000000000001", "occurredAt": now})
	if err := service.PaymentEventHandler()(context.Background(), outbox.Message{Payload: payload}); err != nil {
		t.Fatal(err)
	}
	var emailID string
	if err := service.pool.QueryRow(context.Background(), `SELECT id FROM notifications.notifications WHERE source_event_id='transfer-1' AND channel='EMAIL'`).Scan(&emailID); err != nil {
		t.Fatal(err)
	}
	var logs bytes.Buffer
	service.logger = slog.New(slog.NewJSONHandler(&logs, nil))
	emailPayload, _ := json.Marshal(map[string]string{"notificationId": emailID})
	handler := service.EmailDeliveryHandler()
	for attempt, wantDelay := range map[int]time.Duration{1: time.Minute, 2: 10 * time.Minute} {
		err := handler(context.Background(), outbox.Message{Payload: emailPayload, Attempt: attempt})
		if err == nil {
			t.Fatalf("attempt %d unexpectedly succeeded", attempt)
		}
		if !errors.Is(err, sender.err) {
			t.Fatalf("attempt %d error does not wrap the delivery failure: %v", attempt, err)
		}
		if delay, ok := outbox.RequestedDelay(err); !ok || delay != wantDelay {
			t.Fatalf("attempt %d requested delay=%s ok=%v, want %s", attempt, delay, ok, wantDelay)
		}
	}
	if logs.Len() != 0 {
		t.Fatalf("retryable failures must not log: %s", logs.String())
	}
	if err := handler(context.Background(), outbox.Message{Payload: emailPayload, Attempt: 3}); err != nil {
		t.Fatalf("third attempt should abandon cleanly: %v", err)
	}
	logged := logs.String()
	if strings.Count(logged, "\n") != 1 || !strings.Contains(logged, `"level":"WARN"`) || !strings.Contains(logged, `"notification_id":"`+emailID+`"`) || !strings.Contains(logged, `"attempt":3`) {
		t.Fatalf("abandonment log=%s", logged)
	}
	if strings.Contains(logged, "player@example.com") || strings.Contains(logged, "mail unavailable") || strings.Contains(logged, "Có báo chuyển khoản mới") {
		t.Fatalf("abandonment log leaks recipient, error or content: %s", logged)
	}
	var emailStatus, inAppStatus string
	if err := service.pool.QueryRow(context.Background(), `SELECT delivery_status FROM notifications.notifications WHERE id=$1`, emailID).Scan(&emailStatus); err != nil {
		t.Fatal(err)
	}
	if err := service.pool.QueryRow(context.Background(), `SELECT delivery_status FROM notifications.notifications WHERE source_event_id='transfer-1' AND channel='IN_APP'`).Scan(&inAppStatus); err != nil {
		t.Fatal(err)
	}
	if emailStatus != "ABANDONED" || inAppStatus != "SENT" || sender.sent != 3 {
		t.Fatalf("email=%s in_app=%s sends=%d", emailStatus, inAppStatus, sender.sent)
	}
}

func TestCancellationInvalidatesScheduledReminders(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	joined, _ := json.Marshal(map[string]any{"eventId": "joined-1", "recipientId": "40000000-0000-4000-8000-000000000001", "hostId": "50000000-0000-4000-8000-000000000001", "matchId": "60000000-0000-4000-8000-000000000001", "participationId": "70000000-0000-4000-8000-000000000001", "startAt": now.Add(30 * time.Hour), "occurredAt": now})
	if err := service.JoinedHandler()(context.Background(), outbox.Message{Payload: joined}); err != nil {
		t.Fatal(err)
	}
	cancelled, _ := json.Marshal(map[string]any{"eventId": "cancel-1", "playerId": "40000000-0000-4000-8000-000000000001", "hostId": "50000000-0000-4000-8000-000000000001", "matchId": "60000000-0000-4000-8000-000000000001", "participationId": "70000000-0000-4000-8000-000000000001", "cause": "HOST_MATCH_CANCELLATION", "occurredAt": now.Add(time.Hour)})
	if err := service.CancellationHandler()(context.Background(), outbox.Message{Payload: cancelled}); err != nil {
		t.Fatal(err)
	}
	var pending int
	if err := service.pool.QueryRow(context.Background(), `SELECT count(*) FROM notifications.notifications WHERE purpose LIKE 'MATCH_REMINDER:%' AND delivery_status IN('PENDING','RETRY_PENDING')`).Scan(&pending); err != nil || pending != 0 {
		t.Fatalf("pending=%d error=%v", pending, err)
	}
}

func TestReminderEmailOptOutKeepsInAppReminders(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	recipient := "80000000-0000-4000-8000-000000000001"
	if err := service.SetEmailReminders(context.Background(), recipient, false); err != nil {
		t.Fatal(err)
	}
	joined, _ := json.Marshal(map[string]any{"eventId": "joined-opt-out", "recipientId": recipient, "hostId": "81000000-0000-4000-8000-000000000001", "matchId": "82000000-0000-4000-8000-000000000001", "participationId": "83000000-0000-4000-8000-000000000001", "startAt": now.Add(30 * time.Hour), "occurredAt": now})
	if err := service.JoinedHandler()(context.Background(), outbox.Message{Payload: joined}); err != nil {
		t.Fatal(err)
	}
	var reminderEmail, reminderInApp int
	if err := service.pool.QueryRow(context.Background(), `SELECT count(*) FILTER(WHERE channel='EMAIL'),count(*) FILTER(WHERE channel='IN_APP') FROM notifications.notifications WHERE purpose LIKE 'MATCH_REMINDER:%'`).Scan(&reminderEmail, &reminderInApp); err != nil {
		t.Fatal(err)
	}
	if reminderEmail != 0 || reminderInApp != 2 {
		t.Fatalf("email=%d in_app=%d", reminderEmail, reminderInApp)
	}
}

func TestNotificationListPaginates(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	recipient := "90000000-0000-4000-8000-000000000001"
	for i := 1; i <= 3; i++ {
		service.clock = clock.Fixed{Time: now.Add(time.Duration(i) * time.Minute)}
		// Each event happens a minute after the last; the inbox orders by when an item became visible.
		payload, _ := json.Marshal(map[string]any{"eventId": fmt.Sprintf("page-%d", i), "kind": "RECEIPT_ACKNOWLEDGED", "recipientId": recipient, "matchId": "91000000-0000-4000-8000-000000000001", "occurredAt": now.Add(time.Duration(i) * time.Minute)})
		if err := service.PaymentEventHandler()(context.Background(), outbox.Message{ID: "page-message", Payload: payload}); err != nil {
			t.Fatal(err)
		}
	}
	first, err := service.List(context.Background(), recipient, 2, "")
	if err != nil || len(first.Items) != 2 || first.NextCursor == "" {
		t.Fatalf("first=%+v error=%v", first, err)
	}
	if !first.Items[0].ScheduledAt.After(first.Items[1].ScheduledAt) {
		t.Fatalf("not newest first: %+v", first.Items)
	}
	second, err := service.List(context.Background(), recipient, 2, first.NextCursor)
	if err != nil || len(second.Items) != 1 || second.NextCursor != "" {
		t.Fatalf("second=%+v error=%v", second, err)
	}
	if !second.Items[0].ScheduledAt.Before(first.Items[1].ScheduledAt) {
		t.Fatalf("second page overlaps: %+v", second.Items)
	}
	if _, err = service.List(context.Background(), recipient, 2, "garbage"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("garbage cursor err=%v", err)
	}
}

// A reminder is created when the player joins but must not reach the inbox (or the unread badge)
// before its time; once due it is the newest item, not buried at the join time.
func TestInAppRemindersStayHiddenUntilDue(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	recipient := "a0000000-0000-4000-8000-000000000001"
	joined, _ := json.Marshal(map[string]any{"eventId": "joined-due", "recipientId": recipient, "hostId": "a1000000-0000-4000-8000-000000000001", "matchId": "a2000000-0000-4000-8000-000000000001", "participationId": "a3000000-0000-4000-8000-000000000001", "startAt": now.Add(30 * time.Hour), "occurredAt": now})
	if err := service.JoinedHandler()(context.Background(), outbox.Message{Payload: joined}); err != nil {
		t.Fatal(err)
	}
	page, err := service.List(context.Background(), recipient, 20, "")
	if err != nil || len(page.Items) != 1 || page.Items[0].Purpose != "MATCH_JOINED" {
		t.Fatalf("right after joining: %+v error=%v", page.Items, err)
	}
	// 24 hours before the start (now+6h) the first reminder is due; the 2-hour one is not.
	service.clock = clock.Fixed{Time: now.Add(7 * time.Hour)}
	page, err = service.List(context.Background(), recipient, 20, "")
	if err != nil || len(page.Items) != 2 || !strings.HasPrefix(page.Items[0].Purpose, "MATCH_REMINDER:") {
		t.Fatalf("after the 24h reminder is due: %+v error=%v", page.Items, err)
	}
	if !page.Items[0].ScheduledAt.Equal(now.Add(6 * time.Hour)) {
		t.Fatalf("reminder scheduled at %v", page.Items[0].ScheduledAt)
	}
}

// After a cancellation the player must not be told "Sắp đến giờ chơi" for a match they left.
func TestCancellationHidesInAppReminders(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	recipient := "b0000000-0000-4000-8000-000000000001"
	participation := "b3000000-0000-4000-8000-000000000001"
	joined, _ := json.Marshal(map[string]any{"eventId": "joined-hide", "recipientId": recipient, "hostId": "b1000000-0000-4000-8000-000000000001", "matchId": "b2000000-0000-4000-8000-000000000001", "participationId": participation, "startAt": now.Add(30 * time.Hour), "occurredAt": now})
	if err := service.JoinedHandler()(context.Background(), outbox.Message{Payload: joined}); err != nil {
		t.Fatal(err)
	}
	cancelled, _ := json.Marshal(map[string]any{"eventId": "cancel-hide", "playerId": recipient, "hostId": "b1000000-0000-4000-8000-000000000001", "matchId": "b2000000-0000-4000-8000-000000000001", "participationId": participation, "cause": "PLAYER_WITHDRAWAL", "occurredAt": now.Add(time.Hour)})
	if err := service.CancellationHandler()(context.Background(), outbox.Message{Payload: cancelled}); err != nil {
		t.Fatal(err)
	}
	service.clock = clock.Fixed{Time: now.Add(29 * time.Hour)}
	page, err := service.List(context.Background(), recipient, 20, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range page.Items {
		if strings.HasPrefix(item.Purpose, "MATCH_REMINDER:") {
			t.Fatalf("cancelled participation still shows a reminder: %+v", page.Items)
		}
	}
}

// The outbox can run the cancellation late. A reminder that fell due between the cancellation and
// the handler must still disappear: it is about a match the player has left.
func TestLateCancellationHandlerHidesRemindersDueAfterCancelling(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	recipient := "c0000000-0000-4000-8000-000000000001"
	participation := "c3000000-0000-4000-8000-000000000001"
	joined, _ := json.Marshal(map[string]any{"eventId": "joined-late", "recipientId": recipient, "hostId": "c1000000-0000-4000-8000-000000000001", "matchId": "c2000000-0000-4000-8000-000000000001", "participationId": participation, "startAt": now.Add(30 * time.Hour), "occurredAt": now})
	if err := service.JoinedHandler()(context.Background(), outbox.Message{Payload: joined}); err != nil {
		t.Fatal(err)
	}
	// Cancelled 5 hours in; the handler only runs at 7 hours, after the 24H reminder (due at 6 hours).
	service.clock = clock.Fixed{Time: now.Add(7 * time.Hour)}
	cancelled, _ := json.Marshal(map[string]any{"eventId": "cancel-late", "playerId": recipient, "hostId": "c1000000-0000-4000-8000-000000000001", "matchId": "c2000000-0000-4000-8000-000000000001", "participationId": participation, "cause": "PLAYER_WITHDRAWAL", "occurredAt": now.Add(5 * time.Hour)})
	if err := service.CancellationHandler()(context.Background(), outbox.Message{Payload: cancelled}); err != nil {
		t.Fatal(err)
	}
	page, err := service.List(context.Background(), recipient, 20, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range page.Items {
		if strings.HasPrefix(item.Purpose, "MATCH_REMINDER:") {
			t.Fatalf("a reminder due after the cancellation is still listed: %+v", page.Items)
		}
	}
}

// Both parties of a decided case learn that it changed, once each even when the
// event is redelivered, and neither notification carries the decision text.
func TestModerationDecidedNotifiesReporterAndTargetOnce(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	reporter, target := "40000000-0000-4000-8000-000000000001", "40000000-0000-4000-8000-000000000002"
	payload, _ := json.Marshal(map[string]any{"eventId": "case-decided:e1", "caseId": "40000000-0000-4000-8000-0000000000c1", "reporterId": reporter, "targetActorId": target, "status": "DECIDED", "occurredAt": now})
	handler := service.ModerationDecidedHandler()
	for range 2 {
		if err := handler(context.Background(), outbox.Message{Payload: payload}); err != nil {
			t.Fatal(err)
		}
	}
	for _, recipient := range []string{reporter, target} {
		page, err := service.List(context.Background(), recipient, 20, "")
		if err != nil || len(page.Items) != 1 {
			t.Fatalf("%s items=%+v err=%v", recipient, page.Items, err)
		}
		item := page.Items[0]
		if item.Purpose != "MODERATION_DECIDED" || item.ActionPath != "/reports" || item.Title != moderationDecidedTitle || item.Body != moderationDecidedBody {
			t.Fatalf("%s notification=%+v", recipient, item)
		}
	}
	var emails int
	if err := service.pool.QueryRow(context.Background(), `SELECT count(*) FROM notifications.notifications WHERE source_event_id='case-decided:e1' AND channel='EMAIL'`).Scan(&emails); err != nil || emails != 2 {
		t.Fatalf("emails=%d err=%v", emails, err)
	}

	// A case without a target notifies only the reporter.
	alone, _ := json.Marshal(map[string]any{"eventId": "case-decided:e2", "reporterId": reporter, "status": "RESOLVED", "occurredAt": now})
	if err := handler(context.Background(), outbox.Message{Payload: alone}); err != nil {
		t.Fatal(err)
	}
	var recipients int
	if err := service.pool.QueryRow(context.Background(), `SELECT count(DISTINCT recipient_id) FROM notifications.notifications WHERE source_event_id='case-decided:e2'`).Scan(&recipients); err != nil || recipients != 1 {
		t.Fatalf("recipients=%d err=%v", recipients, err)
	}
}

// Each cause has its own reader and its own news; none speaks of refunds (D-33).
func TestCancellationTellsTheRightPersonWhatHappened(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service := notificationIntegrationService(t, now, &CaptureEmailSender{})
	const player, host = "40000000-0000-4000-8000-000000000001", "50000000-0000-4000-8000-000000000001"
	const matchID = "60000000-0000-4000-8000-000000000001"
	for i, tc := range []struct{ cause, recipient, title, path string }{
		{"HOST_MATCH_CANCELLATION", player, "Host đã hủy kèo", "/matches/" + matchID},
		{"HOST_REMOVAL", player, "Host đã mời bạn ra khỏi kèo", "/matches/" + matchID},
		{"PLAYER_WITHDRAWAL", host, "Có người rút khỏi kèo", "/matches/" + matchID + "/manage"},
	} {
		payload, _ := json.Marshal(map[string]any{"eventId": tc.cause, "playerId": player, "hostId": host, "matchId": matchID, "participationId": "70000000-0000-4000-8000-000000000001", "cause": tc.cause, "occurredAt": now.Add(time.Duration(i-3) * time.Minute)})
		if err := service.CancellationHandler()(context.Background(), outbox.Message{Payload: payload}); err != nil {
			t.Fatal(err)
		}
		page, err := service.List(context.Background(), tc.recipient, 1, "")
		if err != nil || len(page.Items) != 1 {
			t.Fatalf("%s: items=%d error=%v", tc.cause, len(page.Items), err)
		}
		if got := page.Items[0]; got.Title != tc.title || got.ActionPath != tc.path || strings.Contains(got.Body, "hoàn tiền") {
			t.Errorf("%s: %q %q %q", tc.cause, got.Title, got.ActionPath, got.Body)
		}
	}
}
