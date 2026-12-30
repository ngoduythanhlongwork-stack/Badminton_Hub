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
	"github.com/jackc/pgx/v5/pgxpool"
)

// Without this notice a Host learns of a request only by opening the match,
// while the player is waiting for an answer (PRD E12).
func assertHostHearsOnce(t *testing.T, pool *pgxpool.Pool, composition r1Composition, base string, host testSession, matchID string) {
	t.Helper()
	deliverLatestTopic(t, pool, composition, "matches.requested")
	deliverLatestTopic(t, pool, composition, "matches.requested")
	var notices []map[string]any
	for _, raw := range itemsOf(t, requestJSON(t, http.MethodGet, base+"/me/notifications", host.AccessToken, "", nil, http.StatusOK)) {
		if item := raw.(map[string]any); item["title"] == "Có người xin vào kèo" {
			notices = append(notices, item)
		}
	}
	if len(notices) != 1 || notices[0]["body"] != "Xem hồ sơ và duyệt trong Quản lý kèo. Người này chưa có suất." || notices[0]["actionPath"] != "/matches/"+matchID+"/manage" {
		t.Fatalf("host notices=%v", notices)
	}
}

// The Host's phone number may appear in one place only: the response for one
// match, to someone MA-BR12 allows. Lists, events and notices never carry it.
func TestMatchListsNeverCarryTheHostContact(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool, identity.Migrations(), players.Migrations(), venues.Migrations(), matches.Migrations(), payments.Migrations(), notifications.Migrations(), communication.Migrations(), moderation.Migrations(), recommendations.Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	composition, err := composeR1(pool, config.Config{IdentityTokenSecret: "test_identity_token_secret_32_bytes_minimum"}, quiet)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(httpapi.NewHandlerWithOptions(httpapi.Options{Register: composition.routes.Register, Logger: quiet}))
	defer server.Close()
	base := server.URL + "/api/v1"

	admin := registerVerifyLogin(t, server.URL, pool, composition, "contact-admin@example.com")
	host := registerVerifyLogin(t, server.URL, pool, composition, "contact-host@example.com")
	player := registerVerifyLogin(t, server.URL, pool, composition, "contact-player@example.com")
	other := registerVerifyLogin(t, server.URL, pool, composition, "contact-other@example.com")
	for _, session := range []testSession{admin, host, player, other} {
		completeOnboarding(t, server.URL, session.AccessToken, "Contact", "INTERMEDIATE")
	}
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "contact bootstrap"}); err != nil {
		t.Fatal(err)
	}
	application := requestJSON(t, http.MethodPost, base+"/organizer-applications", host.AccessToken, "", map[string]any{"reason": "host", "contact": "contact-host@example.com"}, http.StatusCreated)
	requestJSON(t, http.MethodPost, base+"/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "eligible"}, http.StatusNoContent)
	venue := requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", map[string]any{"name": "San Contact", "address": "1 Nguyen Trai", "area": "Quan 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 1"}}, http.StatusCreated)
	venueID := stringField(t, venue, "id")
	requestJSON(t, http.MethodPost, base+"/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)

	const contact = "0901234567"
	start := time.Now().UTC().Add(48 * time.Hour)
	draft := map[string]any{"title": "Keo Contact", "description": "Contact", "format": "DOUBLES", "style": "SOCIAL", "rules": "Dung gio", "venueId": venueID, "court": "Court 1", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 1, "maxLevel": 6, "capacity": 4, "feeMinor": 80000, "currency": "VND", "joinMode": "APPROVAL_REQUIRED", "hostPlays": true, "courtAttested": true}
	requestJSON(t, http.MethodPost, base+"/matches", host.AccessToken, "", draft, http.StatusBadRequest)
	draft["hostContact"] = contact
	created := requestJSON(t, http.MethodPost, base+"/matches", host.AccessToken, "", draft, http.StatusCreated)
	match := base + "/matches/" + stringField(t, created, "id")
	published := requestJSON(t, http.MethodPost, match+"/publish", host.AccessToken, "", nil, http.StatusOK)
	if created["hostContact"] != contact || published["hostContact"] != contact {
		t.Fatalf("host sees create=%v publish=%v", created["hostContact"], published["hostContact"])
	}
	requestJSON(t, http.MethodPost, match+"/join", player.AccessToken, "contact-join", nil, http.StatusCreated)
	assertHostHearsOnce(t, pool, composition, base, host, stringField(t, created, "id"))

	detail := func(token string) any {
		t.Helper()
		body := requestJSON(t, http.MethodGet, match, token, "", nil, http.StatusOK)
		value, present := body["hostContact"]
		if present && value == "" {
			t.Error("an empty hostContact was sent instead of leaving the field out")
		}
		return value
	}
	if got := detail(player.AccessToken); got != contact {
		t.Errorf("requester sees %v", got)
	}
	for name, token := range map[string]string{"guest": "", "someone who has not asked": other.AccessToken} {
		if got := detail(token); got != nil {
			t.Errorf("%s sees %v", name, got)
		}
	}

	for _, path := range []string{"/matches", "/recommendations/matches", "/me/activity?view=upcoming", "/me/activity?view=hosted"} {
		for _, session := range []testSession{host, player, other} {
			body := requestJSON(t, http.MethodGet, base+path, session.AccessToken, "", nil, http.StatusOK)
			encoded, marshalErr := json.Marshal(body)
			if marshalErr != nil {
				t.Fatal(marshalErr)
			}
			if strings.Contains(string(encoded), contact) {
				t.Errorf("%s carries the contact: %s", path, encoded)
			}
		}
	}
	var events, carrying int
	if err = pool.QueryRow(ctx, `SELECT count(*),count(*) FILTER (WHERE payload::text LIKE '%'||$1||'%') FROM platform.outbox_messages`, contact).Scan(&events, &carrying); err != nil || events == 0 || carrying != 0 {
		t.Fatalf("outbox events=%d carrying=%d error=%v", events, carrying, err)
	}

	patched := map[string]any{"description": "Contact", "capacity": 4, "hostContact": "Zalo: Long"}
	if got := requestJSON(t, http.MethodPatch, match, host.AccessToken, "contact-fix", patched, http.StatusOK)["hostContact"]; got != "Zalo: Long" {
		t.Errorf("after the correction the host sees %v", got)
	}
	patched["hostContact"] = " "
	requestJSON(t, http.MethodPatch, match, host.AccessToken, "contact-blank", patched, http.StatusBadRequest)
}
