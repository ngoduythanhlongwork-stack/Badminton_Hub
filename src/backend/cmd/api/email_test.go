package main

import (
	"context"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/config"
	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/notifications"
	"badmintonhub/internal/platform/smtpmail"
)

func TestIdentityMailerBuildsFrontendLinks(t *testing.T) {
	var sent smtpmail.Message
	mailer := identityMailer{webBaseURL: "https://app.example", send: func(_ context.Context, m smtpmail.Message) error { sent = m; return nil }}
	expires := time.Date(2026, 12, 2, 17, 30, 0, 0, time.UTC)
	if err := mailer.Send(context.Background(), identity.EmailMessage{Kind: "VERIFY_EMAIL", Recipient: "a@example.com", Token: "abc", ExpiresAt: expires, IdempotencyKey: "k1"}); err != nil {
		t.Fatal(err)
	}
	if sent.Subject != "Xác minh email cho Badminton Hub" || sent.To != "a@example.com" || sent.MessageID != "k1" {
		t.Fatalf("unexpected message: %+v", sent)
	}
	want := "Chào bạn,\n\nNhấn vào liên kết sau để xác minh email (hiệu lực đến 03/12/2026 00:30):\nhttps://app.example/verify-email?token=abc\n\nNếu bạn không đăng ký, hãy bỏ qua email này."
	if sent.TextBody != want {
		t.Fatalf("body = %q, want %q", sent.TextBody, want)
	}
	if err := mailer.Send(context.Background(), identity.EmailMessage{Kind: "RESET_PASSWORD", Recipient: "a@example.com", Token: "abc", ExpiresAt: expires, IdempotencyKey: "k2"}); err != nil {
		t.Fatal(err)
	}
	if sent.Subject != "Đặt lại mật khẩu Badminton Hub" || !strings.Contains(sent.TextBody, "https://app.example/reset-password?token=abc") || !strings.HasSuffix(sent.TextBody, "Nếu bạn không yêu cầu, hãy bỏ qua email này.") {
		t.Fatalf("unexpected reset message: %+v", sent)
	}
	if err := mailer.Send(context.Background(), identity.EmailMessage{Kind: "OTHER", Recipient: "a@example.com"}); err == nil {
		t.Fatal("unknown kind accepted")
	}
}

func TestSMTPConfigRequiresTLSOnlyInProduction(t *testing.T) {
	base := config.Config{EmailDelivery: "smtp", SMTPHost: "smtp.example", SMTPPort: 587, SMTPUsername: "user", SMTPPassword: "secret", EmailFrom: "no-reply@example.com"}
	for environment, want := range map[string]bool{"production": true, "development": false, "staging": false, "": false} {
		cfg := base
		cfg.Environment = environment
		got := smtpConfig(cfg)
		if got.RequireTLS != want {
			t.Errorf("environment %q: RequireTLS=%v, want %v", environment, got.RequireTLS, want)
		}
		if got.Host != "smtp.example" || got.Port != 587 || got.Username != "user" || got.Password != "secret" || got.From != "no-reply@example.com" {
			t.Errorf("environment %q: config not copied: %+v", environment, got)
		}
	}
}

func TestNotificationMailerAppendsActionLink(t *testing.T) {
	var sent smtpmail.Message
	mailer := notificationMailer{webBaseURL: "https://app.example", send: func(_ context.Context, m smtpmail.Message) error { sent = m; return nil }}
	if err := mailer.Send(context.Background(), notifications.EmailMessage{Recipient: "a@example.com", Subject: "Trận mới", Body: "Nội dung", ActionPath: "/matches/m1", IdempotencyKey: "n1"}); err != nil {
		t.Fatal(err)
	}
	if sent.Subject != "Trận mới" || sent.TextBody != "Nội dung\n\nhttps://app.example/matches/m1" || sent.MessageID != "n1" {
		t.Fatalf("unexpected message: %+v", sent)
	}
	if err := mailer.Send(context.Background(), notifications.EmailMessage{Recipient: "a@example.com", Subject: "s", Body: "b", IdempotencyKey: "n2"}); err != nil {
		t.Fatal(err)
	}
	if sent.TextBody != "b" {
		t.Fatalf("body without action = %q", sent.TextBody)
	}
}
