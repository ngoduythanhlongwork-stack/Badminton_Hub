package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"badmintonhub/internal/modules/players"
)

type stubBadges struct {
	own, public []players.Badge
	err         error
}

func (s stubBadges) OwnBadges(context.Context, string) ([]players.Badge, error) { return s.own, s.err }
func (s stubBadges) PublicBadges(context.Context, string) ([]players.Badge, error) {
	return s.public, s.err
}

func badgeRequest(t *testing.T, routes R1Routes, path string) (int, map[string]any) {
	t.Helper()
	mux := http.NewServeMux()
	routes.Register(mux)
	request := httptest.NewRequest(http.MethodGet, path, nil)
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, request)
	var body map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode %s: %v", response.Body.String(), err)
	}
	return response.Code, body
}

// The list is always an array, earnedAt is null until earned, and the fields
// are exactly what the contract names.
func TestPublicBadgesResponseShape(t *testing.T) {
	earnedAt := time.Date(2026, 11, 1, 20, 0, 0, 0, time.UTC)
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	routes := R1Routes{Logger: quiet, Badges: stubBadges{public: []players.Badge{{Code: players.BadgeFirstMatch, Earned: true, Progress: 1, Target: 1, EarnedAt: &earnedAt}}}}
	status, body := badgeRequest(t, routes, "/api/v1/players/p1/badges")
	items, _ := body["items"].([]any)
	if status != http.StatusOK || len(items) != 1 {
		t.Fatalf("status=%d body=%v", status, body)
	}
	item := items[0].(map[string]any)
	if len(item) != 5 || item["code"] != "FIRST_MATCH" || item["earned"] != true || item["progress"] != 1.0 || item["target"] != 1.0 || item["earnedAt"] != "2026-11-01T20:00:00Z" {
		t.Fatalf("item=%v", item)
	}

	routes.Badges = stubBadges{public: nil}
	status, body = badgeRequest(t, routes, "/api/v1/players/p1/badges")
	if items, ok := body["items"].([]any); status != http.StatusOK || !ok || len(items) != 0 {
		t.Fatalf("hidden badges must be an empty array: status=%d body=%v", status, body)
	}

	routes.Badges = stubBadges{err: players.ErrNotFound}
	if status, body = badgeRequest(t, routes, "/api/v1/players/p1/badges"); status != http.StatusNotFound {
		t.Fatalf("unknown player status=%d body=%v", status, body)
	}
}

func TestMyBadgesRequiresAuthentication(t *testing.T) {
	status, body := badgeRequest(t, R1Routes{Badges: stubBadges{}}, "/api/v1/me/badges")
	if status != http.StatusUnauthorized && status != http.StatusServiceUnavailable {
		t.Fatalf("anonymous /me/badges status=%d body=%v", status, body)
	}
}

// The profile form needs to know which field failed, not only that one did.
func TestInvalidAvatarNamesTheField(t *testing.T) {
	response := httptest.NewRecorder()
	R1Routes{}.writeDomainError(response, httptest.NewRequest(http.MethodPut, "/api/v1/me/onboarding", nil), players.ErrInvalidAvatar)
	var body ErrorBody
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if response.Code != http.StatusBadRequest || body.Error.Code != "validation_failed" || body.Error.Details["field"] != "avatarUrl" {
		t.Fatalf("status=%d body=%+v", response.Code, body)
	}
	response = httptest.NewRecorder()
	R1Routes{}.writeDomainError(response, httptest.NewRequest(http.MethodPut, "/api/v1/me/onboarding", nil), players.ErrInvalidProfile)
	var other ErrorBody
	if err := json.Unmarshal(response.Body.Bytes(), &other); err != nil {
		t.Fatal(err)
	}
	if other.Error.Code != "validation_failed" || other.Error.Details != nil {
		t.Fatalf("other validation errors keep no details: %+v", other)
	}
}
