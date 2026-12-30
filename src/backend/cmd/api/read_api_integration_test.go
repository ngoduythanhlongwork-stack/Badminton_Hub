//go:build integration

package main

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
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

func errorCode(t *testing.T, body map[string]any) string {
	t.Helper()
	inner, ok := body["error"].(map[string]any)
	if !ok {
		t.Fatalf("no error object in %v", body)
	}
	code, _ := inner["code"].(string)
	return code
}

func TestSelfReadAPIsOverHTTP(t *testing.T) {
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

	admin := registerVerifyLogin(t, server.URL, pool, composition, "read-admin@example.com")
	host := registerVerifyLogin(t, server.URL, pool, composition, "read-host@example.com")
	player := registerVerifyLogin(t, server.URL, pool, composition, "read-player@example.com")
	other := registerVerifyLogin(t, server.URL, pool, composition, "read-other@example.com")
	completeOnboarding(t, server.URL, admin.AccessToken, "Read Admin", "BEGINNER")
	completeOnboarding(t, server.URL, host.AccessToken, "Read Host", "INTERMEDIATE")
	completeOnboarding(t, server.URL, player.AccessToken, "Read Player", "INTERMEDIATE")
	completeOnboarding(t, server.URL, other.AccessToken, "Read Other", "INTERMEDIATE")
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "read api bootstrap"}); err != nil {
		t.Fatal(err)
	}

	// Authentication is required on every route.
	for _, path := range []string{"/me", "/me/organizer-application", "/matches/00000000-0000-0000-0000-000000000001/participation", "/me/blocks", "/me/notification-preferences"} {
		body := requestJSON(t, http.MethodGet, base+path, "", "", nil, http.StatusUnauthorized)
		if code := errorCode(t, body); code != "authentication_required" {
			t.Fatalf("%s code=%q", path, code)
		}
	}

	// GET /me
	me := requestJSON(t, http.MethodGet, base+"/me", host.AccessToken, "", nil, http.StatusOK)
	account, _ := me["account"].(map[string]any)
	if account["email"] != "read-host@example.com" || account["id"] != host.AccountID {
		t.Fatalf("me=%v", me)
	}
	if perms, ok := me["permissions"].([]any); !ok || len(perms) != 0 {
		t.Fatalf("player permissions=%v", me["permissions"])
	}

	// Organizer application
	missing := requestJSON(t, http.MethodGet, base+"/me/organizer-application", host.AccessToken, "", nil, http.StatusNotFound)
	if errorCode(t, missing) != "not_found" {
		t.Fatalf("missing=%v", missing)
	}
	application := requestJSON(t, http.MethodPost, base+"/organizer-applications", host.AccessToken, "", map[string]any{"reason": "read host", "contact": "read-host@example.com"}, http.StatusCreated)
	pending := requestJSON(t, http.MethodGet, base+"/me/organizer-application", host.AccessToken, "", nil, http.StatusOK)
	if pending["status"] != "PENDING" {
		t.Fatalf("application=%v", pending)
	}
	requestJSON(t, http.MethodPost, base+"/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "eligible"}, http.StatusNoContent)
	me = requestJSON(t, http.MethodGet, base+"/me", host.AccessToken, "", nil, http.StatusOK)
	perms, _ := me["permissions"].([]any)
	found := false
	for _, item := range perms {
		grant, _ := item.(map[string]any)
		if grant["permission"] == "matches.publish.own" && grant["scopeType"] == "OWN" {
			found = true
		}
	}
	if !found {
		t.Fatalf("organizer permission missing: %v", me)
	}

	// Participation
	venue := requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", map[string]any{"name": "San Read", "address": "1 Nguyen Trai", "area": "Quan 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 1"}}, http.StatusCreated)
	venueID := stringField(t, venue, "id")
	requestJSON(t, http.MethodPost, base+"/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)
	start := time.Now().UTC().Add(48 * time.Hour)
	created := requestJSON(t, http.MethodPost, base+"/matches", host.AccessToken, "", map[string]any{"title": "Keo Read", "description": "Read api", "format": "DOUBLES", "style": "SOCIAL", "rules": "Dung gio", "venueId": venueID, "court": "Court 1", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 3, "feeMinor": 0, "currency": "VND", "joinMode": "INSTANT", "hostPlays": true, "courtAttested": true, "hostContact": "0900 000 000"}, http.StatusCreated)
	matchID := stringField(t, created, "id")
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/publish", host.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodGet, base+"/matches/"+matchID+"/participation", player.AccessToken, "", nil, http.StatusNotFound)
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/join", player.AccessToken, "read-join-player", nil, http.StatusCreated)
	joined := requestJSON(t, http.MethodGet, base+"/matches/"+matchID+"/participation", player.AccessToken, "", nil, http.StatusOK)
	if joined["status"] != "JOINED" || joined["playerId"] != player.AccountID {
		t.Fatalf("participation=%v", joined)
	}
	requestJSON(t, http.MethodGet, base+"/matches/"+matchID+"/participation", other.AccessToken, "", nil, http.StatusNotFound)

	// Blocks
	requestJSON(t, http.MethodPut, base+"/me/blocks/"+other.AccountID, player.AccessToken, "", nil, http.StatusNoContent)
	blocks := requestJSON(t, http.MethodGet, base+"/me/blocks", player.AccessToken, "", nil, http.StatusOK)
	items, ok := blocks["items"].([]any)
	if !ok || len(items) != 1 {
		t.Fatalf("blocks=%v", blocks)
	}
	if first, _ := items[0].(map[string]any); first["accountId"] != other.AccountID || first["createdAt"] == nil {
		t.Fatalf("block item=%v", items[0])
	}
	requestJSON(t, http.MethodDelete, base+"/me/blocks/"+other.AccountID, player.AccessToken, "", nil, http.StatusNoContent)
	blocks = requestJSON(t, http.MethodGet, base+"/me/blocks", player.AccessToken, "", nil, http.StatusOK)
	if items, ok = blocks["items"].([]any); !ok || len(items) != 0 {
		t.Fatalf("blocks after unblock=%v", blocks)
	}

	// Notification preferences
	prefs := requestJSON(t, http.MethodGet, base+"/me/notification-preferences", player.AccessToken, "", nil, http.StatusOK)
	if prefs["emailReminders"] != true {
		t.Fatalf("default prefs=%v", prefs)
	}
	requestJSON(t, http.MethodPut, base+"/me/notification-preferences", player.AccessToken, "", map[string]any{"emailReminders": false}, http.StatusOK)
	prefs = requestJSON(t, http.MethodGet, base+"/me/notification-preferences", player.AccessToken, "", nil, http.StatusOK)
	if prefs["emailReminders"] != false {
		t.Fatalf("updated prefs=%v", prefs)
	}
}
