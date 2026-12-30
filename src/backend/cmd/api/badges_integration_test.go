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

func badgeItems(t *testing.T, body map[string]any) []map[string]any {
	t.Helper()
	raw, ok := body["items"].([]any)
	if !ok {
		t.Fatalf("items missing from %v", body)
	}
	items := make([]map[string]any, len(raw))
	for i, item := range raw {
		items[i] = item.(map[string]any)
	}
	return items
}

func assertBadgeItem(t *testing.T, item map[string]any, code string, earned bool, progress, target float64, earnedAt *time.Time) {
	t.Helper()
	if item["code"] != code || item["earned"] != earned || item["progress"] != progress || item["target"] != target {
		t.Fatalf("badge=%v, want %s earned=%v %v/%v", item, code, earned, progress, target)
	}
	if earnedAt == nil {
		if item["earnedAt"] != nil {
			t.Fatalf("%s earnedAt=%v, want null", code, item["earnedAt"])
		}
		return
	}
	got, err := time.Parse(time.RFC3339Nano, item["earnedAt"].(string))
	if err != nil || !got.Equal(*earnedAt) {
		t.Fatalf("%s earnedAt=%v, want %v (the match end)", code, item["earnedAt"], earnedAt)
	}
}

// Five accounts are registered; registration allows ten per hour per source.
func TestBadgesAndAvatarPresetsOverHTTP(t *testing.T) {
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

	admin := registerVerifyLogin(t, server.URL, pool, composition, "badge-admin@example.com")
	host := registerVerifyLogin(t, server.URL, pool, composition, "badge-host@example.com")
	player := registerVerifyLogin(t, server.URL, pool, composition, "badge-player@example.com")
	noShow := registerVerifyLogin(t, server.URL, pool, composition, "badge-noshow@example.com")
	unfinished := registerVerifyLogin(t, server.URL, pool, composition, "badge-unfinished@example.com")
	completeOnboarding(t, server.URL, admin.AccessToken, "Badge Admin", "BEGINNER")
	completeOnboarding(t, server.URL, host.AccessToken, "Badge Host", "INTERMEDIATE")
	completeOnboarding(t, server.URL, player.AccessToken, "Badge Player", "INTERMEDIATE")
	completeOnboarding(t, server.URL, noShow.AccessToken, "Badge NoShow", "INTERMEDIATE")
	requestJSON(t, http.MethodPut, base+"/me/onboarding", unfinished.AccessToken, "", map[string]any{"displayName": "Chua xong"}, http.StatusOK)

	// Avatar presets (D-27).
	profileBody := func(extra map[string]any) map[string]any {
		body := map[string]any{"displayName": "Badge Player", "dateOfBirth": "2000-01-01", "experience": "1_TO_3_YEARS", "skillLevel": "INTERMEDIATE", "preferredFormats": []string{"DOUBLES"}, "playStyles": []string{"SOCIAL"}, "usualPeriods": []string{"EVENING"}, "regularArea": "Quận 1"}
		for key, value := range extra {
			body[key] = value
		}
		return body
	}
	for _, rejected := range []string{"https://example.com/me.png", "preset:vot"} {
		invalid := requestJSON(t, http.MethodPut, base+"/me/onboarding", player.AccessToken, "", profileBody(map[string]any{"avatarUrl": rejected}), http.StatusBadRequest)
		details, _ := invalid["error"].(map[string]any)["details"].(map[string]any)
		if errorCode(t, invalid) != "validation_failed" || details["field"] != "avatarUrl" {
			t.Fatalf("avatar %q: %v", rejected, invalid)
		}
	}
	saved := requestJSON(t, http.MethodPut, base+"/me/onboarding", player.AccessToken, "", profileBody(map[string]any{"avatarUrl": "preset:service-box"}), http.StatusOK)
	if saved["avatarUrl"] != "preset:service-box" || saved["badgesPublic"] != false {
		t.Fatalf("saved profile=%v", saved)
	}
	if public := requestJSON(t, http.MethodGet, base+"/players/"+player.AccountID, "", "", nil, http.StatusOK); public["avatar"] != "preset:service-box" {
		t.Fatalf("public avatar=%v", public)
	}
	if public := requestJSON(t, http.MethodGet, base+"/players/"+host.AccountID, "", "", nil, http.StatusOK); public["avatar"] != nil {
		t.Fatalf("no avatar must be null: %v", public)
	}
	if _, err = pool.Exec(ctx, `UPDATE players.profiles SET avatar_url='https://legacy.example.com/a.png' WHERE account_id=$1`, host.AccountID); err != nil {
		t.Fatal(err)
	}
	if public := requestJSON(t, http.MethodGet, base+"/players/"+host.AccountID, "", "", nil, http.StatusOK); public["avatar"] != nil {
		t.Fatalf("legacy URL must read as null publicly: %v", public)
	}
	if owner := requestJSON(t, http.MethodGet, base+"/me/onboarding", host.AccessToken, "", nil, http.StatusOK); owner["avatarUrl"] != nil {
		t.Fatalf("legacy URL must read as null for the owner: %v", owner)
	}

	// Before any play: all four, none earned.
	requestJSON(t, http.MethodGet, base+"/me/badges", "", "", nil, http.StatusUnauthorized)
	fresh := badgeItems(t, requestJSON(t, http.MethodGet, base+"/me/badges", player.AccessToken, "", nil, http.StatusOK))
	if len(fresh) != 4 {
		t.Fatalf("fresh badges=%v", fresh)
	}
	assertBadgeItem(t, fresh[0], "FIRST_MATCH", false, 0, 1, nil)
	assertBadgeItem(t, fresh[1], "PRESENT_10", false, 0, 10, nil)
	assertBadgeItem(t, fresh[2], "NEW_PARTNERS", false, 0, 10, nil)
	assertBadgeItem(t, fresh[3], "STEADY_HOST", false, 0, 5, nil)

	// One completed match: host (playing) and player present, noShow absent.
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "badge integration bootstrap"}); err != nil {
		t.Fatal(err)
	}
	application := requestJSON(t, http.MethodPost, base+"/organizer-applications", host.AccessToken, "", map[string]any{"reason": "Badge host", "contact": "badge-host@example.com"}, http.StatusCreated)
	requestJSON(t, http.MethodPost, base+"/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "eligible"}, http.StatusNoContent)
	venueID := stringField(t, requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", map[string]any{"name": "San Badge", "address": "1 Le Loi", "area": "Quan 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 1"}}, http.StatusCreated), "id")
	requestJSON(t, http.MethodPost, base+"/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)
	start := time.Now().UTC().Add(48 * time.Hour)
	matchBody := map[string]any{"title": "Keo Badge", "description": "Badges", "format": "DOUBLES", "style": "SOCIAL", "rules": "Dung gio", "venueId": venueID, "court": "Court 1", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 4, "feeMinor": 0, "currency": "VND", "joinMode": "INSTANT", "hostPlays": true, "courtAttested": true, "hostContact": "0900 000 000"}
	matchID := stringField(t, requestJSON(t, http.MethodPost, base+"/matches", host.AccessToken, "", matchBody, http.StatusCreated), "id")
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/publish", host.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/join", player.AccessToken, "badge-join-player", nil, http.StatusCreated)
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/join", noShow.AccessToken, "badge-join-noshow", nil, http.StatusCreated)
	now := time.Now().UTC()
	if _, err = pool.Exec(ctx, `UPDATE matches.matches SET start_at=$2,end_at=$3,status='IN_PROGRESS' WHERE id=$1`, matchID, now.Add(-2*time.Hour), now.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	participations := map[string]string{}
	rows, err := pool.Query(ctx, `SELECT player_id::text,id::text FROM matches.participations WHERE match_id=$1`, matchID)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var account, pid string
		if err = rows.Scan(&account, &pid); err != nil {
			t.Fatal(err)
		}
		participations[account] = pid
	}
	rows.Close()
	for key, mark := range map[string]struct{ account, status string }{"badge-att-host": {host.AccountID, "CHECKED_IN"}, "badge-att-player": {player.AccountID, "CHECKED_IN"}, "badge-att-noshow": {noShow.AccountID, "NO_SHOW"}} {
		requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/participants/"+participations[mark.account]+"/attendance", host.AccessToken, key, map[string]any{"status": mark.status}, http.StatusOK)
	}
	matchEnd := now.Add(-25 * time.Hour).Truncate(time.Microsecond)
	if _, err = pool.Exec(ctx, `UPDATE matches.matches SET start_at=$2,end_at=$3 WHERE id=$1`, matchID, matchEnd.Add(-2*time.Hour), matchEnd); err != nil {
		t.Fatal(err)
	}
	if count, completeErr := composition.routes.Matches.CompleteDueMatches(ctx, 100); completeErr != nil || count != 1 {
		t.Fatalf("complete count=%d err=%v", count, completeErr)
	}

	mine := badgeItems(t, requestJSON(t, http.MethodGet, base+"/me/badges", player.AccessToken, "", nil, http.StatusOK))
	assertBadgeItem(t, mine[0], "FIRST_MATCH", true, 1, 1, &matchEnd)
	assertBadgeItem(t, mine[1], "PRESENT_10", false, 1, 10, nil)
	// The host was present; the no-show was not, and does not count.
	assertBadgeItem(t, mine[2], "NEW_PARTNERS", false, 1, 10, nil)
	assertBadgeItem(t, mine[3], "STEADY_HOST", false, 0, 5, nil)
	hostBadges := badgeItems(t, requestJSON(t, http.MethodGet, base+"/me/badges", host.AccessToken, "", nil, http.StatusOK))
	assertBadgeItem(t, hostBadges[0], "FIRST_MATCH", true, 1, 1, &matchEnd)
	assertBadgeItem(t, hostBadges[3], "STEADY_HOST", false, 1, 5, nil)
	absent := badgeItems(t, requestJSON(t, http.MethodGet, base+"/me/badges", noShow.AccessToken, "", nil, http.StatusOK))
	assertBadgeItem(t, absent[0], "FIRST_MATCH", false, 0, 1, nil)

	// Visibility: off by default, so others see nothing even when earned.
	if hidden := badgeItems(t, requestJSON(t, http.MethodGet, base+"/players/"+player.AccountID+"/badges", noShow.AccessToken, "", nil, http.StatusOK)); len(hidden) != 0 {
		t.Fatalf("badges shown before opting in: %v", hidden)
	}
	if on := requestJSON(t, http.MethodPut, base+"/me/onboarding", player.AccessToken, "", profileBody(map[string]any{"avatarUrl": "preset:service-box", "badgesPublic": true}), http.StatusOK); on["badgesPublic"] != true {
		t.Fatalf("turn on=%v", on)
	}
	shown := badgeItems(t, requestJSON(t, http.MethodGet, base+"/players/"+player.AccountID+"/badges", "", "", nil, http.StatusOK))
	if len(shown) != 1 {
		t.Fatalf("public badges=%v, want only the earned one", shown)
	}
	assertBadgeItem(t, shown[0], "FIRST_MATCH", true, 1, 1, &matchEnd)
	// Saving the profile without the field keeps the choice.
	if kept := requestJSON(t, http.MethodPut, base+"/me/onboarding", player.AccessToken, "", profileBody(nil), http.StatusOK); kept["badgesPublic"] != true || kept["avatarUrl"] != nil {
		t.Fatalf("omitted badgesPublic must stay on (avatar, a snapshot field, clears): %v", kept)
	}
	requestJSON(t, http.MethodPut, base+"/me/onboarding", player.AccessToken, "", profileBody(map[string]any{"badgesPublic": false}), http.StatusOK)
	if hidden := badgeItems(t, requestJSON(t, http.MethodGet, base+"/players/"+player.AccountID+"/badges", "", "", nil, http.StatusOK)); len(hidden) != 0 {
		t.Fatalf("badges shown after opting out: %v", hidden)
	}

	// Same answers as GET /players/{id} for players without a public profile.
	for _, id := range []string{unfinished.AccountID, "00000000-0000-4000-8000-000000000009"} {
		requestJSON(t, http.MethodGet, base+"/players/"+id, "", "", nil, http.StatusNotFound)
		if missing := requestJSON(t, http.MethodGet, base+"/players/"+id+"/badges", "", "", nil, http.StatusNotFound); errorCode(t, missing) != "not_found" {
			t.Fatalf("player %s badges=%v", id, missing)
		}
	}
	requestJSON(t, http.MethodGet, base+"/players/not-a-uuid", "", "", nil, http.StatusBadRequest)
	requestJSON(t, http.MethodGet, base+"/players/not-a-uuid/badges", "", "", nil, http.StatusBadRequest)
}
