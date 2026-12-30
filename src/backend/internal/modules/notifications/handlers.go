package notifications

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"badmintonhub/internal/platform/outbox"
	"github.com/jackc/pgx/v5"
)

type event struct {
	EventID, Kind, RecipientID, HostID, MatchID, ParticipationID string
	StartAt, OccurredAt                                          time.Time
}

func (s *Service) PaymentEventHandler() outbox.Handler {
	return func(ctx context.Context, message outbox.Message) error {
		var payload event
		if err := json.Unmarshal(message.Payload, &payload); err != nil {
			return errors.New("decode payment notification event")
		}
		title, body := paymentCopy(payload.Kind)
		if title == "" {
			return ErrInvalid
		}
		return s.create(ctx, payload.EventID, 1, payload.RecipientID, payload.Kind, title, body, "/payments", payload.OccurredAt, nil, true)
	}
}

func paymentCopy(kind string) (string, string) {
	switch kind {
	case "TRANSFER_REPORTED":
		return "Có báo chuyển khoản mới", "Người chơi đã báo chuyển khoản. Vui lòng kiểm tra giao dịch trước khi xác nhận."
	case "RECEIPT_ACKNOWLEDGED":
		return "Host đã ghi nhận tiền", "Host đã ghi nhận khoản thực nhận. Trạng thái tham gia được xác nhận riêng."
	case "TRANSFER_NOT_FOUND":
		return "Host chưa tìm thấy giao dịch", "Host chưa tìm thấy khoản chuyển và đã để lại lý do đối soát."
	case "REFUND_DUE":
		return "Có khoản cần hoàn", "Một nghĩa vụ hoàn tiền đã được tạo và cần xử lý trong 48 giờ."
	case "REFUND_REPORTED_SENT":
		return "Host đã báo gửi hoàn tiền", "Host đã báo gửi khoản hoàn. Vui lòng kiểm tra và xác nhận hoặc tranh chấp."
	default:
		return "", ""
	}
}

// Copy for MODERATION_DECIDED. It is the same for the reporter and the target
// and never carries the decision: the inbox shows only that something changed,
// and the case itself is read on /reports.
const (
	moderationDecidedTitle = "Admin đã xử lý một báo cáo liên quan đến bạn"
	moderationDecidedBody  = "Xem kết quả và thời hạn kháng nghị trong mục Báo cáo."
	moderationDecidedPath  = "/reports"
)

// ModerationDecidedHandler consumes moderation.case-decided and notifies the
// reporter and, when there is one, the target of the case.
func (s *Service) ModerationDecidedHandler() outbox.Handler {
	type caseDecided struct {
		EventID       string    `json:"eventId"`
		ReporterID    string    `json:"reporterId"`
		TargetActorID string    `json:"targetActorId"`
		OccurredAt    time.Time `json:"occurredAt"`
	}
	return func(ctx context.Context, message outbox.Message) error {
		var payload caseDecided
		if err := json.Unmarshal(message.Payload, &payload); err != nil {
			return errors.New("decode moderation decided event")
		}
		recipients := []string{payload.ReporterID}
		if payload.TargetActorID != "" && payload.TargetActorID != payload.ReporterID {
			recipients = append(recipients, payload.TargetActorID)
		}
		for _, recipient := range recipients {
			if err := s.create(ctx, payload.EventID, 1, recipient, "MODERATION_DECIDED", moderationDecidedTitle, moderationDecidedBody, moderationDecidedPath, payload.OccurredAt, nil, true); err != nil {
				return fmt.Errorf("notifying moderation decision: %w", err)
			}
		}
		return nil
	}
}

// RequestedHandler consumes matches.requested and tells the Host that a player
// is waiting for an answer.
func (s *Service) RequestedHandler() outbox.Handler {
	return func(ctx context.Context, message outbox.Message) error {
		var payload event
		if err := json.Unmarshal(message.Payload, &payload); err != nil {
			return errors.New("decode join request event")
		}
		return s.create(ctx, payload.EventID, 1, payload.RecipientID, "JOIN_REQUESTED", "Có người xin vào kèo", "Xem hồ sơ và duyệt trong Quản lý kèo. Người này chưa có suất.", "/matches/"+payload.MatchID+"/manage", payload.OccurredAt, nil, true)
	}
}

func (s *Service) JoinedHandler() outbox.Handler {
	return func(ctx context.Context, message outbox.Message) error {
		var payload event
		if err := json.Unmarshal(message.Payload, &payload); err != nil {
			return errors.New("decode joined event")
		}
		if err := s.create(ctx, payload.EventID, 1, payload.RecipientID, "MATCH_JOINED", "Đã xác nhận tham gia", "Suất của bạn đã được xác nhận.", "/matches/"+payload.MatchID, payload.OccurredAt, &payload.StartAt, true); err != nil {
			return err
		}
		emailReminders, err := s.emailRemindersEnabled(ctx, payload.RecipientID)
		if err != nil {
			return err
		}
		for _, offset := range []struct {
			name     string
			duration time.Duration
		}{{"24H", 24 * time.Hour}, {"2H", 2 * time.Hour}} {
			scheduled := payload.StartAt.Add(-offset.duration)
			if scheduled.After(payload.OccurredAt) {
				purpose := "MATCH_REMINDER:" + payload.ParticipationID + ":" + offset.name
				if err := s.create(ctx, payload.EventID+":reminder:"+offset.name, 1, payload.RecipientID, purpose, "Sắp đến giờ chơi", "Kèo cầu lông sắp bắt đầu. Hãy kiểm tra lại giờ và sân trong ứng dụng.", "/matches/"+payload.MatchID, scheduled, &payload.StartAt, emailReminders); err != nil {
					return err
				}
			}
		}
		return nil
	}
}

func (s *Service) CancellationHandler() outbox.Handler {
	type cancellation struct {
		EventID, MatchID, ParticipationID, PlayerID, HostID, Cause string
		OccurredAt                                                 time.Time `json:"occurredAt"`
	}
	return func(ctx context.Context, message outbox.Message) error {
		var payload cancellation
		if err := json.Unmarshal(message.Payload, &payload); err != nil {
			return errors.New("decode cancellation notification event")
		}
		if err := s.CancelReminders(ctx, payload.ParticipationID, payload.OccurredAt); err != nil {
			return err
		}
		recipient, path := payload.PlayerID, "/matches/"+payload.MatchID
		title, body := "Host đã hủy kèo", "Mở kèo để xem lý do Host đưa ra."
		switch payload.Cause {
		case "PLAYER_WITHDRAWAL":
			recipient, path = payload.HostID, path+"/manage"
			title, body = "Có người rút khỏi kèo", "Chỗ của người này đã được trả lại. Xem lý do trong Quản lý kèo."
		case "HOST_REMOVAL":
			title, body = "Host đã mời bạn ra khỏi kèo", "Bạn không còn chỗ trong kèo này. Mở kèo để xem lý do Host đưa ra."
		}
		return s.create(ctx, payload.EventID, 1, recipient, "MATCH_CANCELLED", title, body, path, payload.OccurredAt, nil, true)
	}
}

func (s *Service) EmailDeliveryHandler() outbox.Handler {
	type payload struct {
		NotificationID string `json:"notificationId"`
	}
	return func(ctx context.Context, message outbox.Message) error {
		var body payload
		if err := json.Unmarshal(message.Payload, &body); err != nil {
			return errors.New("decode notification email obligation")
		}
		var item Notification
		err := scan(s.pool.QueryRow(ctx, `SELECT id,source_event_id,source_version,recipient_id,channel,purpose,template_version,title,body,action_path,scheduled_at,valid_until,delivery_status,attempt_count,last_error,sent_at,read_at,created_at,updated_at FROM notifications.notifications WHERE id=$1`, body.NotificationID), &item)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		now := s.clock.Now().UTC()
		if item.DeliveryStatus == "SENT" || item.DeliveryStatus == "CANCELLED" || item.DeliveryStatus == "ABANDONED" || (item.ValidUntil != nil && !item.ValidUntil.After(now)) {
			return nil
		}
		email, err := s.directory.EmailForAccount(ctx, item.RecipientID)
		if err != nil {
			return s.recordDeliveryFailure(ctx, item.ID, message.Attempt, err)
		}
		err = s.sender.Send(ctx, EmailMessage{Recipient: email, Subject: item.Title, Body: item.Body, ActionPath: item.ActionPath, IdempotencyKey: item.ID})
		if err != nil {
			return s.recordDeliveryFailure(ctx, item.ID, message.Attempt, err)
		}
		_, err = s.pool.Exec(ctx, `UPDATE notifications.notifications SET delivery_status='SENT',attempt_count=$2,last_error='',sent_at=$3,updated_at=$3 WHERE id=$1`, item.ID, message.Attempt, now)
		return err
	}
}

func (s *Service) recordDeliveryFailure(ctx context.Context, notificationID string, attempt int, deliveryErr error) error {
	now := s.clock.Now().UTC()
	lastError := deliveryErr.Error()
	if len(lastError) > 300 {
		lastError = lastError[:300]
	}
	status := "RETRY_PENDING"
	if attempt >= 3 {
		status = "ABANDONED"
	}
	_, err := s.pool.Exec(ctx, `UPDATE notifications.notifications SET delivery_status=$2,attempt_count=$3,last_error=$4,updated_at=$5 WHERE id=$1`, notificationID, status, attempt, lastError, now)
	if err != nil {
		return err
	}
	if status == "ABANDONED" {
		// Only ids and counts: never the recipient, subject or body (ADR-010).
		s.logger.Warn("notification email abandoned", "notification_id", notificationID, "attempt", attempt)
		return nil
	}
	// D-20 allows three attempts; spacing them lets a relay outage of minutes pass.
	delay := deliveryRetrySecond
	if attempt >= 2 {
		delay = deliveryRetryThird
	}
	return outbox.RetryAfter(fmt.Errorf("email delivery failed: %w", deliveryErr), delay)
}

const (
	deliveryRetrySecond = time.Minute
	deliveryRetryThird  = 10 * time.Minute
)
