package identity

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/modules/identity/internal/application"
	"badmintonhub/internal/platform/clock"
	"badmintonhub/internal/platform/outbox"
)

func TestEmailOutboxHandlerSkipsExpiredLinks(t *testing.T) {
	now := time.Date(2026, 12, 3, 12, 0, 0, 0, time.UTC)
	cases := []struct {
		name      string
		expiresAt time.Time
		wantSent  bool
	}{
		{"still valid", now.Add(time.Minute), true},
		{"expires exactly now", now, false},
		{"expired during an outage", now.Add(-time.Hour), false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			payload, err := json.Marshal(application.EmailObligation{Kind: "RESET_PASSWORD", Recipient: "player@example.com", TokenID: "token-1", AccountID: "account-1", Purpose: "RESET_PASSWORD", ExpiresAt: tc.expiresAt})
			if err != nil {
				t.Fatal(err)
			}
			var logs bytes.Buffer
			sender := &CaptureEmailSender{}
			handler, err := NewEmailOutboxHandler(sender, []byte("test_identity_token_secret_32_bytes_minimum"), clock.Fixed{Time: now}, slog.New(slog.NewTextHandler(&logs, nil)))
			if err != nil {
				t.Fatal(err)
			}
			if err = handler(context.Background(), outbox.Message{ID: "message-1", Topic: "identity.email", Payload: payload}); err != nil {
				t.Fatalf("an expired link must complete the message, not retry it: %v", err)
			}
			if sent := len(sender.Messages()) == 1; sent != tc.wantSent {
				t.Fatalf("sent=%v, want %v", sent, tc.wantSent)
			}
			if !tc.wantSent {
				out := logs.String()
				if !strings.Contains(out, "expired") || !strings.Contains(out, "message-1") || strings.Contains(out, "player@example.com") {
					t.Fatalf("skip log must name the message and not the recipient: %s", out)
				}
			}
		})
	}
}
