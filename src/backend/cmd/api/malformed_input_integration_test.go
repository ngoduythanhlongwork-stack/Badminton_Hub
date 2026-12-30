//go:build integration

package main

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/config"
	"badmintonhub/internal/httpapi"
	"badmintonhub/internal/modules/communication"
	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/moderation"
	"badmintonhub/internal/modules/notifications"
	"badmintonhub/internal/modules/payments"
	"badmintonhub/internal/modules/players"
	"badmintonhub/internal/modules/recommendations"
	"badmintonhub/internal/modules/venues"
	"badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

// Two accounts are registered here (registration is limited to ten per hour per
// source): an admin, and a host who owns the one real match the room routes need.
func TestMalformedInputNeverReturns500(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool, identity.Migrations(), players.Migrations(), venues.Migrations(), matches.Migrations(), payments.Migrations(), notifications.Migrations(), communication.Migrations(), moderation.Migrations(), recommendations.Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	composition, err := composeR1(pool, config.Config{IdentityTokenSecret: "test_identity_token_secret_32_bytes_minimum"}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(httpapi.NewHandlerWithOptions(httpapi.Options{Register: composition.routes.Register, Logger: slog.New(slog.NewTextHandler(io.Discard, nil))}))
	defer server.Close()
	base := server.URL + "/api/v1"

	admin := registerVerifyLogin(t, server.URL, pool, composition, "malformed-admin@example.com")
	host := registerVerifyLogin(t, server.URL, pool, composition, "malformed-host@example.com")
	completeOnboarding(t, server.URL, admin.AccessToken, "Malformed Admin", "BEGINNER")
	completeOnboarding(t, server.URL, host.AccessToken, "Malformed Host", "INTERMEDIATE")
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "malformed input bootstrap"}); err != nil {
		t.Fatal(err)
	}
	application := requestJSON(t, http.MethodPost, base+"/organizer-applications", host.AccessToken, "", map[string]any{"reason": "malformed host", "contact": "malformed-host@example.com"}, http.StatusCreated)
	requestJSON(t, http.MethodPost, base+"/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "eligible"}, http.StatusNoContent)
	venue := requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", map[string]any{"name": "San Malformed", "address": "1 Nguyen Trai", "area": "Quan 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 1"}}, http.StatusCreated)
	venueID := stringField(t, venue, "id")
	requestJSON(t, http.MethodPost, base+"/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)
	start := time.Now().UTC().Add(48 * time.Hour)
	created := requestJSON(t, http.MethodPost, base+"/matches", host.AccessToken, "", map[string]any{"title": "Keo Malformed", "description": "Malformed input", "format": "DOUBLES", "style": "SOCIAL", "rules": "Dung gio", "venueId": venueID, "court": "Court 1", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 3, "feeMinor": 0, "currency": "VND", "joinMode": "INSTANT", "hostPlays": true, "courtAttested": true, "hostContact": "0900 000 000"}, http.StatusCreated)
	matchID := stringField(t, created, "id")
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/publish", host.AccessToken, "", nil, http.StatusOK)

	for _, tc := range []struct {
		method, path, token string
		wantStatus          int
		wantCode            string
	}{
		{http.MethodGet, "/matches/not-a-uuid", "", http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/venues/not-a-uuid", "", http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/venues?cursor=abc", "", http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/players/not-a-uuid", "", http.StatusBadRequest, "validation_failed"},
		{http.MethodPut, "/me/blocks/x", host.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/matches/x/participation", host.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/matches/x/room/messages", host.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodPost, "/notifications/x/read", host.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/matches?cursor=abc", "", http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/matches/" + matchID + "/room/messages?cursor=abc", host.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/me/notifications?cursor=abc", host.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/admin/moderation/cases?cursor=abc", admin.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/admin/venues?cursor=abc", admin.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/admin/organizer-applications?cursor=abc", admin.AccessToken, http.StatusBadRequest, "validation_failed"},
		{http.MethodGet, "/me/transfer-reports?limit=0", host.AccessToken, http.StatusBadRequest, "invalid_filter"},
		{http.MethodGet, "/me/transfer-reports?limit=101", host.AccessToken, http.StatusBadRequest, "invalid_filter"},
		{http.MethodGet, "/me/transfer-reports?limit=abc", host.AccessToken, http.StatusBadRequest, "invalid_filter"},
		{http.MethodGet, "/me/transfer-reports?status=PAID", host.AccessToken, http.StatusBadRequest, "invalid_filter"},
		{http.MethodGet, "/me/transfer-reports?matchId=not-a-uuid", host.AccessToken, http.StatusBadRequest, "invalid_filter"},
	} {
		status, code := malformedRequest(t, tc.method, base+tc.path, tc.token)
		if status >= 500 || status != tc.wantStatus || code != tc.wantCode {
			t.Errorf("%s %s: status=%d code=%q, want %d %q", tc.method, tc.path, status, code, tc.wantStatus, tc.wantCode)
		}
	}
}

// malformedRequest sends one request and returns the status and error code
// without failing, so every row of the table is reported.
func malformedRequest(t *testing.T, method, url, accessToken string) (int, string) {
	t.Helper()
	request, err := http.NewRequest(method, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	if accessToken != "" {
		request.Header.Set("Authorization", "Bearer "+accessToken)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	payload, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	var body httpapi.ErrorBody
	if len(strings.TrimSpace(string(payload))) > 0 {
		_ = json.Unmarshal(payload, &body)
	}
	return response.StatusCode, body.Error.Code
}
