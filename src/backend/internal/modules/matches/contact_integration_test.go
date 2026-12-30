//go:build integration

package matches

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"
)

const testContact = "0901 234 567 (Zalo)"

// contactMatch creates and publishes an approval match with a contact.
func contactMatch(t *testing.T, r *PostgresRepository, n int, start time.Time) (matchID, host string) {
	t.Helper()
	matchID, host = fmt.Sprintf("d1000000-0000-4000-8000-%012d", n), "d2000000-0000-4000-8000-000000000001"
	seededDraft(t, r, matchID, host, start, JoinApproval)
	if _, err := r.Publish(context.Background(), host, matchID, start.Add(-20*time.Hour)); err != nil {
		t.Fatal(err)
	}
	return matchID, host
}

// The contact is personal data the Host gives to people who asked to play, for
// as long as they need it to settle the match (MA-BR12, MA-AC11 to 13).
func TestHostContactIsReadableOnlyAsMABR12Allows(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	end := start.Add(time.Hour)
	beforeStart, inWindow, afterWindow := start.Add(-time.Hour), end.Add(7*24*time.Hour), end.Add(7*24*time.Hour+time.Second)
	read := func(t *testing.T, viewer, matchID string, now time.Time, want string) {
		t.Helper()
		got, err := r.HostContact(ctx, viewer, matchID, now)
		if err != nil || got != want {
			t.Errorf("viewer %q at %s: contact=%q error=%v, want %q", viewer, now, got, err, want)
		}
	}
	const player = "d3000000-0000-4000-8000-000000000001"
	request := func(t *testing.T, matchID, key string, at time.Time) Participation {
		t.Helper()
		p, err := r.Join(ctx, player, matchID, key, at)
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	n := 0
	next := func(t *testing.T) (string, string) { n++; return contactMatch(t, r, n, start) }
	t0 := start.Add(-10 * time.Hour)

	t.Run("nobody who has not asked", func(t *testing.T) {
		matchID, host := next(t)
		read(t, "", matchID, beforeStart, "")
		read(t, player, matchID, beforeStart, "")
		read(t, host, matchID, beforeStart, testContact)
		read(t, host, matchID, afterWindow, testContact)
	})
	t.Run("a request, until the match starts", func(t *testing.T) {
		matchID, _ := next(t)
		request(t, matchID, "r1", t0)
		read(t, player, matchID, beforeStart, testContact)
		read(t, player, matchID, start, "")
	})
	for _, status := range []ParticipationStatus{ParticipationJoined, ParticipationCheckedIn, ParticipationCompleted, ParticipationNoShow, ParticipationUnknown} {
		t.Run(string(status)+", for 7 days after the end", func(t *testing.T) {
			matchID, _ := next(t)
			p := request(t, matchID, "s"+string(status), t0)
			if _, err := r.pool.Exec(ctx, `UPDATE matches.participations SET status=$2 WHERE id=$1`, p.ID, status); err != nil {
				t.Fatal(err)
			}
			read(t, player, matchID, inWindow, testContact)
			read(t, player, matchID, afterWindow, "")
			// The next cases ask for the same hours, so free the player's schedule.
			if _, err := r.pool.Exec(ctx, `UPDATE matches.participations SET status='REMOVED' WHERE id=$1`, p.ID); err != nil {
				t.Fatal(err)
			}
		})
	}
	t.Run("rejected, then asked again", func(t *testing.T) {
		matchID, host := next(t)
		p := request(t, matchID, "j1", t0)
		if _, err := r.Decide(ctx, host, matchID, p.ID, "reject", ParticipationRejected, "Lệch trình độ", t0.Add(time.Minute)); err != nil {
			t.Fatal(err)
		}
		read(t, player, matchID, beforeStart, "")
		request(t, matchID, "j2", t0.Add(2*time.Minute))
		read(t, player, matchID, beforeStart, testContact)
	})
	t.Run("removed", func(t *testing.T) {
		matchID, host := next(t)
		p := request(t, matchID, "m1", t0)
		if _, err := r.Decide(ctx, host, matchID, p.ID, "approve", ParticipationJoined, "", t0.Add(time.Minute)); err != nil {
			t.Fatal(err)
		}
		if _, err := r.Decide(ctx, host, matchID, p.ID, "remove", ParticipationRemoved, "Đổi đội hình", t0.Add(2*time.Minute)); err != nil {
			t.Fatal(err)
		}
		read(t, player, matchID, beforeStart, "")
	})
	t.Run("withdrawn, even when the host cancels later", func(t *testing.T) {
		matchID, host := next(t)
		p := request(t, matchID, "w1", t0)
		if _, err := r.CancelParticipation(ctx, player, p.ID, "withdraw", "Bận", t0.Add(time.Minute)); err != nil {
			t.Fatal(err)
		}
		read(t, player, matchID, beforeStart, "")
		if _, err := r.CancelMatch(ctx, host, matchID, "cancel-w", "Sân đóng cửa", t0.Add(2*time.Minute)); err != nil {
			t.Fatal(err)
		}
		read(t, player, matchID, beforeStart, "")
	})
	for _, approved := range []bool{false, true} {
		t.Run(fmt.Sprintf("cancelled by the host, approved=%v", approved), func(t *testing.T) {
			matchID, host := next(t)
			p := request(t, matchID, fmt.Sprintf("c%v", approved), t0)
			if approved {
				if _, err := r.Decide(ctx, host, matchID, p.ID, "approve-c", ParticipationJoined, "", t0.Add(time.Minute)); err != nil {
					t.Fatal(err)
				}
			}
			if _, err := r.CancelMatch(ctx, host, matchID, fmt.Sprintf("cancel-%v", approved), "Sân đóng cửa", t0.Add(2*time.Minute)); err != nil {
				t.Fatal(err)
			}
			read(t, player, matchID, inWindow, testContact)
			read(t, player, matchID, afterWindow, "")
		})
	}
	if _, err := r.HostContact(ctx, player, "d1000000-0000-4000-8000-999999999999", t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown match error=%v", err)
	}
}

func TestPurgeHostContactsAfter30Days(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	end := start.Add(time.Hour)
	matchID, host := contactMatch(t, r, 1, start)
	contact := "0987 654 321"
	if _, err := r.UpdatePublished(ctx, host, matchID, "typo", "Mô tả", 4, &contact, start.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	if n, err := r.PurgeHostContacts(ctx, end.Add(29*24*time.Hour)); err != nil || n != 0 {
		t.Fatalf("purged=%d error=%v at 29 days", n, err)
	}
	if got, err := r.HostContact(ctx, host, matchID, end); err != nil || got != contact {
		t.Fatalf("contact=%q error=%v at 29 days", got, err)
	}
	if n, err := r.PurgeHostContacts(ctx, end.Add(31*24*time.Hour)); err != nil || n != 1 {
		t.Fatalf("purged=%d error=%v at 31 days", n, err)
	}
	if got, err := r.HostContact(ctx, host, matchID, end); err != nil || got != "" {
		t.Fatalf("contact=%q error=%v at 31 days", got, err)
	}
	// The command log must not outlive the contact it was given.
	var left int
	if err := r.pool.QueryRow(ctx, `SELECT count(*) FROM matches.command_results WHERE resource_id=$1 AND action='update-published'`, matchID).Scan(&left); err != nil || left != 0 {
		t.Fatalf("command results left=%d error=%v", left, err)
	}
}

// A Host who mistyped the number corrects it without cancelling (MA-BR06).
func TestUpdatePublishedCanCorrectTheContact(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Add(24 * time.Hour)
	matchID, host := contactMatch(t, r, 1, start)
	now := start.Add(-time.Hour)
	contact := func() string {
		t.Helper()
		got, err := r.HostContact(ctx, host, matchID, now)
		if err != nil {
			t.Fatal(err)
		}
		return got
	}
	if _, err := r.UpdatePublished(ctx, host, matchID, "keep", "Mô tả mới", 4, nil, now); err != nil || contact() != testContact {
		t.Fatalf("contact=%q error=%v after an edit that leaves it out", contact(), err)
	}
	fixed, other := "0987 654 321", "0911 111 111"
	if _, err := r.UpdatePublished(ctx, host, matchID, "fix", "Mô tả mới", 4, &fixed, now); err != nil || contact() != fixed {
		t.Fatalf("contact=%q error=%v", contact(), err)
	}
	if _, err := r.UpdatePublished(ctx, host, matchID, "fix", "Mô tả mới", 4, &other, now); !errors.Is(err, ErrIdempotencyConflict) {
		t.Fatalf("same key, other contact: error=%v", err)
	}
	var fingerprint string
	if err := r.pool.QueryRow(ctx, `SELECT fingerprint FROM matches.command_results WHERE action='update-published' AND idempotency_key='fix'`).Scan(&fingerprint); err != nil || strings.Contains(fingerprint, "0987") {
		t.Fatalf("fingerprint=%q error=%v carries the contact", fingerprint, err)
	}
}

// A pending request ends with the match too, so its player is told like the ones
// who had a place (NOTIFICATIONS: everyone affected). They paid nothing: no refund.
func TestCancellingAMatchTellsPlayersStillWaiting(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	at := start.Add(-10 * time.Hour)
	matchID, host := contactMatch(t, r, 1, start)
	const waiting, left = "d3000000-0000-4000-8000-000000000001", "d3000000-0000-4000-8000-000000000002"
	if _, err := r.Join(ctx, waiting, matchID, "ask-waiting", at); err != nil {
		t.Fatal(err)
	}
	gone, err := r.Join(ctx, left, matchID, "ask-left", at)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = r.CancelParticipation(ctx, left, gone.ID, "out", "Bận", at.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.CancelMatch(ctx, host, matchID, "cancel", "Sân đóng cửa", at.Add(2*time.Minute)); err != nil {
		t.Fatal(err)
	}
	told := func(player string) (n int, refund string) {
		t.Helper()
		if err := r.pool.QueryRow(ctx, `SELECT count(*),coalesce(min(payload->>'RefundOutcome'),'') FROM platform.outbox_messages WHERE topic='matches.cancelled' AND payload->>'PlayerID'=$1`, player).Scan(&n, &refund); err != nil {
			t.Fatal(err)
		}
		return n, refund
	}
	if n, refund := told(waiting); n != 1 || refund != "NONE" {
		t.Errorf("waiting player: events=%d refund=%q, want 1 NONE", n, refund)
	}
	if n, _ := told(left); n != 0 {
		t.Errorf("player who had withdrawn: events=%d, want 0", n)
	}
}
