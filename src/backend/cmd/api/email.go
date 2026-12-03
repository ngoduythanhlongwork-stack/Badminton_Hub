package main

import (
	"context"
	"fmt"
	"net/url"
	"time"

	"badmintonhub/internal/config"
	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/notifications"
	"badmintonhub/internal/platform/smtpmail"
)

// identityMailer adapts identity email obligations to SMTP messages.
type identityMailer struct {
	send       func(context.Context, smtpmail.Message) error
	webBaseURL string
}

func (m identityMailer) Send(ctx context.Context, message identity.EmailMessage) error {
	var subject, path, closing string
	switch message.Kind {
	case "VERIFY_EMAIL":
		subject, path, closing = "Xác minh email cho Badminton Hub", "/verify-email", "Nếu bạn không đăng ký, hãy bỏ qua email này."
	case "RESET_PASSWORD":
		subject, path, closing = "Đặt lại mật khẩu Badminton Hub", "/reset-password", "Nếu bạn không yêu cầu, hãy bỏ qua email này."
	default:
		return fmt.Errorf("unsupported identity email kind %q", message.Kind)
	}
	link := m.webBaseURL + path + "?token=" + url.QueryEscape(message.Token)
	body := fmt.Sprintf("Chào bạn,\n\nNhấn vào liên kết sau để xác minh email (hiệu lực đến %s):\n%s\n\n%s", formatLocalExpiry(message.ExpiresAt), link, closing)
	if message.Kind == "RESET_PASSWORD" {
		body = fmt.Sprintf("Chào bạn,\n\nNhấn vào liên kết sau để đặt lại mật khẩu (hiệu lực đến %s):\n%s\n\n%s", formatLocalExpiry(message.ExpiresAt), link, closing)
	}
	if err := m.send(ctx, smtpmail.Message{To: message.Recipient, Subject: subject, TextBody: body, MessageID: message.IdempotencyKey}); err != nil {
		return fmt.Errorf("sending identity email: %w", err)
	}
	return nil
}

// notificationMailer adapts notification emails to SMTP messages.
type notificationMailer struct {
	send       func(context.Context, smtpmail.Message) error
	webBaseURL string
}

func (m notificationMailer) Send(ctx context.Context, message notifications.EmailMessage) error {
	body := message.Body
	if message.ActionPath != "" {
		body += "\n\n" + m.webBaseURL + message.ActionPath
	}
	if err := m.send(ctx, smtpmail.Message{To: message.Recipient, Subject: message.Subject, TextBody: body, MessageID: message.IdempotencyKey}); err != nil {
		return fmt.Errorf("sending notification email: %w", err)
	}
	return nil
}

// selectEmailSenders returns the delivery adapters for cfg. The captured senders are
// non-nil only in capture mode and exist for tests and local inspection.
func selectEmailSenders(cfg config.Config) (identity.EmailSender, notifications.EmailSender, *identity.CaptureEmailSender, *notifications.CaptureEmailSender, error) {
	if cfg.EmailDelivery != "smtp" {
		identityCapture := &identity.CaptureEmailSender{}
		notificationCapture := &notifications.CaptureEmailSender{}
		return identityCapture, notificationCapture, identityCapture, notificationCapture, nil
	}
	sender, err := smtpmail.New(smtpConfig(cfg))
	if err != nil {
		return nil, nil, nil, nil, fmt.Errorf("configuring smtp sender: %w", err)
	}
	return identityMailer{send: sender.Send, webBaseURL: cfg.WebBaseURL}, notificationMailer{send: sender.Send, webBaseURL: cfg.WebBaseURL}, nil, nil, nil
}

// smtpConfig maps cfg to the SMTP adapter's settings. Production requires TLS so
// verification and reset tokens are never sent in clear text.
func smtpConfig(cfg config.Config) smtpmail.Config {
	return smtpmail.Config{Host: cfg.SMTPHost, Port: cfg.SMTPPort, Username: cfg.SMTPUsername, Password: cfg.SMTPPassword, From: cfg.EmailFrom, RequireTLS: cfg.Environment == "production"}
}

func formatLocalExpiry(t time.Time) string {
	location, err := time.LoadLocation("Asia/Ho_Chi_Minh")
	if err != nil {
		location = time.FixedZone("ICT", 7*60*60)
	}
	return t.In(location).Format("02/01/2006 15:04")
}
