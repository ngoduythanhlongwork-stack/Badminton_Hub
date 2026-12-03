package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"badmintonhub/internal/modules/matches"
	"github.com/jackc/pgx/v5/pgconn"
)

func TestR1ProtectedRoutesFailClosed(t *testing.T) {
	handler := NewHandlerWithOptions(Options{Register: R1Routes{}.Register})
	request := httptest.NewRequest(http.MethodPost, "/api/v1/matches/match-1/join", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d", response.Code)
	}
	var body ErrorBody
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Error.Code != "authentication_required" || body.Error.RequestID == "" {
		t.Fatalf("body=%+v", body)
	}
}

func TestSourceKeyUsesRemoteAddressNotForwardedHeader(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	request.RemoteAddr = "203.0.113.10:4321"
	request.Header.Set("X-Forwarded-For", "198.51.100.7")
	routes := R1Routes{}
	first := routes.sourceKey(request)
	request.Header.Set("X-Forwarded-For", "192.0.2.1")
	if second := routes.sourceKey(request); first != second {
		t.Fatal("untrusted forwarding header changed source key")
	}
	request.RemoteAddr = "203.0.113.11:4321"
	if routes.sourceKey(request) == first {
		t.Fatal("different remote address should have a different source key")
	}
}

func TestIdempotencyKeyValidation(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/", nil)
	if _, ok := idempotencyKey(request); ok {
		t.Fatal("missing key accepted")
	}
	request.Header.Set("Idempotency-Key", "join-123")
	if key, ok := idempotencyKey(request); !ok || key != "join-123" {
		t.Fatalf("key=%q ok=%v", key, ok)
	}
	request.Header.Set("Idempotency-Key", string(make([]byte, 129)))
	if _, ok := idempotencyKey(request); ok {
		t.Fatal("oversized key accepted")
	}
}

func TestR1DomainErrorIsStableAndSafe(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/", nil)
	response := httptest.NewRecorder()
	R1Routes{}.writeDomainError(response, request, matches.ErrScheduleConflict)
	var body ErrorBody
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if response.Code != http.StatusConflict || body.Error.Code != "schedule_conflict" {
		t.Fatalf("status=%d body=%+v", response.Code, body)
	}
}

func TestUnhandledDomainErrorIsLoggedButNotLeaked(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	request := httptest.NewRequest(http.MethodGet, "/api/v1/matches", nil)
	response := httptest.NewRecorder()
	routes.writeDomainError(response, request, errors.New("pgx: connection reset"))
	if response.Code != http.StatusInternalServerError || strings.Contains(response.Body.String(), "pgx") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if !strings.Contains(logs.String(), "pgx: connection reset") || !strings.Contains(logs.String(), `"path":"/api/v1/matches"`) {
		t.Fatalf("logs=%s", logs.String())
	}
}

func TestInvalidTextRepresentationIsValidationFailedAndLoggedAtWarn(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	request := httptest.NewRequest(http.MethodGet, "/api/v1/matches/secret-raw-id", nil)
	request.Pattern = "GET /api/v1/matches/{matchID}"
	response := httptest.NewRecorder()
	pgErr := &pgconn.PgError{Code: "22P02", Message: `invalid input syntax for type uuid: "secret-raw-id"`}
	routes.writeDomainError(response, request, fmt.Errorf("loading match: %w", pgErr))
	var body ErrorBody
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if response.Code != http.StatusBadRequest || body.Error.Code != "validation_failed" || body.Error.Message != "Dữ liệu gửi lên không hợp lệ." {
		t.Fatalf("status=%d body=%+v", response.Code, body)
	}
	logged := logs.String()
	if strings.Count(logged, "\n") != 1 || !strings.Contains(logged, `"level":"WARN"`) || !strings.Contains(logged, `"sqlstate":"22P02"`) || !strings.Contains(logged, `"route":"GET /api/v1/matches/{matchID}"`) || !strings.Contains(logged, `"method":"GET"`) {
		t.Fatalf("logs=%s", logged)
	}
	if strings.Contains(logged, "secret-raw-id") || strings.Contains(logged, "invalid input syntax") {
		t.Fatalf("log leaks raw input: %s", logged)
	}
	var record map[string]any
	if err := json.Unmarshal([]byte(logged), &record); err != nil {
		t.Fatal(err)
	}
	for key := range record {
		switch key {
		case "time", "level", "msg", "method", "route", "sqlstate":
		default:
			t.Fatalf("unexpected log attribute %q in %s", key, logged)
		}
	}
}

func TestOtherPostgresErrorsStayInternal(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	response := httptest.NewRecorder()
	routes.writeDomainError(response, httptest.NewRequest(http.MethodGet, "/", nil), &pgconn.PgError{Code: "23505"})
	if response.Code != http.StatusInternalServerError || !strings.Contains(logs.String(), `"level":"ERROR"`) {
		t.Fatalf("status=%d logs=%s", response.Code, logs.String())
	}
}

func TestClientCancellationIs499AndNotLoggedAtError(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug}))}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/matches", nil).WithContext(ctx)
	response := httptest.NewRecorder()
	routes.writeDomainError(response, request, fmt.Errorf("listing matches: %w", context.Canceled))
	var body ErrorBody
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if response.Code != 499 || body.Error.Code != "request_cancelled" {
		t.Fatalf("status=%d body=%+v", response.Code, body)
	}
	if strings.Contains(logs.String(), `"level":"ERROR"`) || strings.Contains(logs.String(), `"level":"WARN"`) {
		t.Fatalf("cancellation logged above debug: %s", logs.String())
	}
}

func TestServerSideCancellationAndDeadlineStay500(t *testing.T) {
	expired, cancel := context.WithCancel(context.Background())
	cancel()
	for name, tc := range map[string]struct {
		ctx context.Context
		err error
	}{
		"canceled while request alive":   {context.Background(), fmt.Errorf("query: %w", context.Canceled)},
		"deadline while request alive":   {context.Background(), fmt.Errorf("query: %w", context.DeadlineExceeded)},
		"deadline after request is done": {expired, fmt.Errorf("query: %w", context.DeadlineExceeded)},
	} {
		var logs bytes.Buffer
		routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
		response := httptest.NewRecorder()
		routes.writeDomainError(response, httptest.NewRequest(http.MethodGet, "/", nil).WithContext(tc.ctx), tc.err)
		var body ErrorBody
		if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if response.Code != http.StatusInternalServerError || body.Error.Code != "internal_error" || !strings.Contains(logs.String(), `"level":"ERROR"`) {
			t.Fatalf("%s: status=%d body=%+v logs=%s", name, response.Code, body, logs.String())
		}
	}
}

func TestKnownDomainErrorIsNotLogged(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	routes.writeDomainError(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/", nil), matches.ErrFull)
	if logs.Len() != 0 {
		t.Fatalf("logs=%s", logs.String())
	}
}
