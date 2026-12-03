package config

import (
	"strings"
	"testing"
)

func TestLoad(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("PUBLIC_BASE_URL", "http://localhost:5080")
	t.Setenv("DATABASE_URL", "postgres://user:password@localhost:5432/test")
	t.Setenv("REDIS_URL", "redis://localhost:6379/0")
	t.Setenv("IDENTITY_TOKEN_SECRET", "test_identity_token_secret_32_bytes_minimum")
	t.Setenv("DEPENDENCY_TIMEOUT", "")
	for _, tc := range []struct {
		value, want string
		invalid     bool
	}{
		{"", "127.0.0.1:5080", false},
		{":8080", ":8080", false},
		{"[::1]:5080", "[::1]:5080", false},
		{"invalid", "", true},
		{":0", "", true},
		{":65536", "", true},
		{":http", "", true},
	} {
		t.Run(tc.value, func(t *testing.T) {
			t.Setenv("HTTP_ADDR", tc.value)
			cfg, err := Load()
			if (err != nil) != tc.invalid {
				t.Fatalf("unexpected error: %v", err)
			}
			if cfg.HTTPAddr != tc.want {
				t.Fatalf("address = %q, want %q", cfg.HTTPAddr, tc.want)
			}
		})
	}
}

func TestProductionRejectsUnsafeConfiguration(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("HTTP_ADDR", ":5080")
	t.Setenv("DATABASE_URL", "postgres://user:password@localhost:5432/test?sslmode=disable")
	t.Setenv("REDIS_URL", "rediss://redis.example.com:6379/0")
	t.Setenv("PUBLIC_BASE_URL", "https://api.example.com")
	t.Setenv("IDENTITY_TOKEN_SECRET", "independent_random_secret_more_than_32_bytes")
	t.Setenv("EMAIL_DELIVERY", "smtp")
	t.Setenv("SMTP_HOST", "smtp.example.com")
	t.Setenv("EMAIL_FROM", "no-reply@example.com")
	t.Setenv("WEB_BASE_URL", "https://app.example.com")
	if _, err := Load(); err == nil {
		t.Fatal("production accepted PostgreSQL TLS disabled")
	}
	t.Setenv("DATABASE_URL", "postgres://user:password@db.example.com:5432/test?sslmode=require")
	t.Setenv("PUBLIC_BASE_URL", "http://api.example.com")
	if _, err := Load(); err == nil {
		t.Fatal("production accepted an HTTP public origin")
	}
	t.Setenv("PUBLIC_BASE_URL", "https://api.example.com")
	t.Setenv("IDENTITY_TOKEN_SECRET", "local_only_change_me_identity_token_secret")
	if _, err := Load(); err == nil {
		t.Fatal("production accepted a placeholder secret")
	}
	t.Setenv("IDENTITY_TOKEN_SECRET", "independent_random_secret_more_than_32_bytes")
	if _, err := Load(); err != nil {
		t.Fatalf("valid production configuration rejected: %v", err)
	}
}

func setProductionEnv(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("HTTP_ADDR", ":5080")
	t.Setenv("DATABASE_URL", "postgres://user:password@db.example.com:5432/test?sslmode=require")
	t.Setenv("REDIS_URL", "rediss://redis.example.com:6379/0")
	t.Setenv("PUBLIC_BASE_URL", "https://api.example.com")
	t.Setenv("IDENTITY_TOKEN_SECRET", "independent_random_secret_more_than_32_bytes")
	t.Setenv("EMAIL_DELIVERY", "smtp")
	t.Setenv("SMTP_HOST", "smtp.example.com")
	t.Setenv("EMAIL_FROM", "no-reply@example.com")
	t.Setenv("WEB_BASE_URL", "https://app.example.com")
}

func TestProductionRequiresSMTPDelivery(t *testing.T) {
	setProductionEnv(t)
	if _, err := Load(); err != nil {
		t.Fatalf("valid production configuration rejected: %v", err)
	}
	t.Setenv("EMAIL_DELIVERY", "")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "EMAIL_DELIVERY") {
		t.Fatalf("production without EMAIL_DELIVERY: %v", err)
	}
	t.Setenv("EMAIL_DELIVERY", "smtp")
	t.Setenv("SMTP_HOST", "")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "SMTP_HOST") {
		t.Fatalf("smtp without SMTP_HOST: %v", err)
	}
	t.Setenv("SMTP_HOST", "smtp.example.com")
	t.Setenv("EMAIL_FROM", "")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "EMAIL_FROM") {
		t.Fatalf("smtp without EMAIL_FROM: %v", err)
	}
	t.Setenv("EMAIL_FROM", "no-reply@example.com")
	t.Setenv("WEB_BASE_URL", "http://app.example.com")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "WEB_BASE_URL") {
		t.Fatalf("production with HTTP web origin: %v", err)
	}
}

func TestEmailDefaults(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("HTTP_ADDR", "")
	t.Setenv("PUBLIC_BASE_URL", "")
	t.Setenv("DATABASE_URL", "postgres://user:password@localhost:5432/test")
	t.Setenv("REDIS_URL", "redis://localhost:6379/0")
	t.Setenv("IDENTITY_TOKEN_SECRET", "test_identity_token_secret_32_bytes_minimum")
	t.Setenv("DEPENDENCY_TIMEOUT", "")
	for _, name := range []string{"EMAIL_DELIVERY", "SMTP_HOST", "SMTP_PORT", "EMAIL_FROM", "WEB_BASE_URL"} {
		t.Setenv(name, "")
	}
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.EmailDelivery != "capture" || cfg.SMTPPort != 587 || cfg.WebBaseURL != "http://localhost:3000" {
		t.Fatalf("defaults = %+v", cfg)
	}
}

func TestTrustedProxyCIDRs(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("HTTP_ADDR", "")
	t.Setenv("PUBLIC_BASE_URL", "http://localhost:5080")
	t.Setenv("DATABASE_URL", "postgres://user:password@localhost:5432/test")
	t.Setenv("REDIS_URL", "redis://localhost:6379/0")
	t.Setenv("IDENTITY_TOKEN_SECRET", "test_identity_token_secret_32_bytes_minimum")
	t.Setenv("DEPENDENCY_TIMEOUT", "")
	t.Setenv("TRUSTED_PROXY_CIDRS", "10.0.0.0/8,192.168.0.0/16")
	cfg, err := Load()
	if err != nil || len(cfg.TrustedProxies) != 2 {
		t.Fatalf("cfg=%v err=%v", cfg.TrustedProxies, err)
	}
	t.Setenv("TRUSTED_PROXY_CIDRS", "abc")
	if _, err := Load(); err == nil {
		t.Fatal("invalid CIDR accepted")
	}
	t.Setenv("TRUSTED_PROXY_CIDRS", "")
	cfg, err = Load()
	if err != nil || len(cfg.TrustedProxies) != 0 {
		t.Fatalf("default cfg=%v err=%v", cfg.TrustedProxies, err)
	}
}
