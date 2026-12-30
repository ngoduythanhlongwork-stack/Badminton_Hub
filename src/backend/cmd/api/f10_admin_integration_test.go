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

func caseByID(t *testing.T, items []any, id string) map[string]any {
	t.Helper()
	for _, item := range items {
		if value := item.(map[string]any); value["id"] == id {
			return value
		}
	}
	t.Fatalf("case %s missing from %v", id, items)
	return nil
}

// Five accounts are registered; registration allows ten per hour per source.
func TestF10AdminConsoleAPIsOverHTTP(t *testing.T) {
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

	admin := registerVerifyLogin(t, server.URL, pool, composition, "f10-admin@example.com")
	host := registerVerifyLogin(t, server.URL, pool, composition, "f10-host@example.com")
	player := registerVerifyLogin(t, server.URL, pool, composition, "f10-player@example.com")
	manager := registerVerifyLogin(t, server.URL, pool, composition, "f10-manager@example.com")
	stranger := registerVerifyLogin(t, server.URL, pool, composition, "f10-stranger@example.com")
	completeOnboarding(t, server.URL, admin.AccessToken, "F10 Admin", "BEGINNER")
	completeOnboarding(t, server.URL, host.AccessToken, "F10 Host", "INTERMEDIATE")
	completeOnboarding(t, server.URL, player.AccessToken, "F10 Player", "INTERMEDIATE")
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "F10 integration bootstrap"}); err != nil {
		t.Fatal(err)
	}

	// GET /admin/accounts/{id}.
	before := requestJSON(t, http.MethodGet, base+"/admin/accounts/"+host.AccountID, admin.AccessToken, "", nil, http.StatusOK)
	if before["id"] != host.AccountID || before["email"] != "f10-host@example.com" || before["state"] != "ACTIVE" || before["emailVerifiedAt"] == nil || before["createdAt"] == nil || before["organizerApplication"] != nil {
		t.Fatalf("account before applying=%v", before)
	}
	if permissions, ok := before["permissions"].([]any); !ok || len(permissions) != 0 {
		t.Fatalf("permissions before approval=%v", before["permissions"])
	}
	application := requestJSON(t, http.MethodPost, base+"/organizer-applications", host.AccessToken, "", map[string]any{"reason": "F10 host", "contact": "f10-host@example.com"}, http.StatusCreated)
	requestJSON(t, http.MethodPost, base+"/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "eligible"}, http.StatusNoContent)
	after := requestJSON(t, http.MethodGet, base+"/admin/accounts/"+host.AccountID, admin.AccessToken, "", nil, http.StatusOK)
	latest, _ := after["organizerApplication"].(map[string]any)
	permissions, _ := after["permissions"].([]any)
	if latest["status"] != "APPROVED" || len(permissions) != 1 || permissions[0].(map[string]any)["permission"] != "matches.publish.own" || permissions[0].(map[string]any)["scopeType"] != "OWN" {
		t.Fatalf("account after approval=%v", after)
	}
	if missing := requestJSON(t, http.MethodGet, base+"/admin/accounts/00000000-0000-4000-8000-000000000001", admin.AccessToken, "", nil, http.StatusNotFound); errorCode(t, missing) != "not_found" {
		t.Fatalf("unknown account=%v", missing)
	}
	if denied := requestJSON(t, http.MethodGet, base+"/admin/accounts/"+host.AccountID, player.AccessToken, "", nil, http.StatusForbidden); errorCode(t, denied) != "forbidden" {
		t.Fatalf("player reading an account=%v", denied)
	}

	// GET /admin/venues/{id}.
	venueBody := map[string]any{"name": "San F10", "address": "1 Le Loi", "area": "Quan 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 1"}}
	venueID := stringField(t, requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", venueBody, http.StatusCreated), "id")
	otherVenueID := stringField(t, requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", map[string]any{"name": "San khac"}, http.StatusCreated), "id")
	draft := requestJSON(t, http.MethodGet, base+"/admin/venues/"+venueID, admin.AccessToken, "", nil, http.StatusOK)
	if managers, ok := draft["managers"].([]any); draft["status"] != "DRAFT" || draft["name"] != "San F10" || !ok || len(managers) != 0 {
		t.Fatalf("draft venue=%v", draft)
	}
	requestJSON(t, http.MethodPut, base+"/venues/"+venueID+"/managers/"+manager.AccountID, admin.AccessToken, "", nil, http.StatusNoContent)
	assigned := requestJSON(t, http.MethodGet, base+"/admin/venues/"+venueID, manager.AccessToken, "", nil, http.StatusOK)
	if managers, _ := assigned["managers"].([]any); len(managers) != 1 || managers[0].(map[string]any)["accountId"] != manager.AccountID || managers[0].(map[string]any)["assignedAt"] == nil {
		t.Fatalf("assigned venue=%v", assigned)
	}
	for _, denied := range []struct{ token, venue string }{{manager.AccessToken, otherVenueID}, {manager.AccessToken, "00000000-0000-4000-8000-000000000002"}, {player.AccessToken, venueID}} {
		if body := requestJSON(t, http.MethodGet, base+"/admin/venues/"+denied.venue, denied.token, "", nil, http.StatusForbidden); errorCode(t, body) != "forbidden" {
			t.Fatalf("venue %s=%v", denied.venue, body)
		}
	}
	if missing := requestJSON(t, http.MethodGet, base+"/admin/venues/00000000-0000-4000-8000-000000000002", admin.AccessToken, "", nil, http.StatusNotFound); errorCode(t, missing) != "not_found" {
		t.Fatalf("unknown venue=%v", missing)
	}
	requestJSON(t, http.MethodGet, base+"/admin/venues/not-a-uuid", admin.AccessToken, "", nil, http.StatusBadRequest)
	requestJSON(t, http.MethodPost, base+"/venues/"+otherVenueID+"/hide", admin.AccessToken, "", nil, http.StatusOK)
	if hidden := requestJSON(t, http.MethodGet, base+"/admin/venues/"+otherVenueID, admin.AccessToken, "", nil, http.StatusOK); hidden["status"] != "HIDDEN" {
		t.Fatalf("hidden venue=%v", hidden)
	}
	requestJSON(t, http.MethodPost, base+"/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)

	// A match and a room message to report.
	start := time.Now().UTC().Add(48 * time.Hour)
	matchBody := map[string]any{"title": "Keo F10", "description": "Moderation", "format": "DOUBLES", "style": "SOCIAL", "rules": "Dung gio", "venueId": venueID, "court": "Court 1", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 4, "feeMinor": 0, "currency": "VND", "joinMode": "INSTANT", "hostPlays": true, "courtAttested": true, "hostContact": "0900 000 000"}
	matchID := stringField(t, requestJSON(t, http.MethodPost, base+"/matches", host.AccessToken, "", matchBody, http.StatusCreated), "id")
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/publish", host.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/join", player.AccessToken, "f10-join", nil, http.StatusCreated)
	message := requestJSON(t, http.MethodPost, base+"/matches/"+matchID+"/room/messages", player.AccessToken, "f10-message", map[string]any{"body": "Tin nhan bi bao cao"}, http.StatusCreated)
	messageID := stringField(t, message, "id")

	report := func(token string, body map[string]any) string {
		t.Helper()
		return stringField(t, requestJSON(t, http.MethodPost, base+"/moderation/reports", token, "", body, http.StatusCreated), "id")
	}
	messageCase := report(host.AccessToken, map[string]any{"subjectType": "MESSAGE", "subjectId": messageID, "targetActorId": player.AccountID, "reason": "HARASSMENT", "description": "Host's private account", "evidenceRef": "evidence/f10"})
	matchCase := report(player.AccessToken, map[string]any{"subjectType": "MATCH", "subjectId": matchID, "targetActorId": host.AccountID, "reason": "FRAUD", "description": "Player's own words"})
	userCase := report(stranger.AccessToken, map[string]any{"subjectType": "USER", "subjectId": player.AccountID, "targetActorId": player.AccountID, "reason": "SPAM", "description": "Stranger report"})
	goneCase := report(stranger.AccessToken, map[string]any{"subjectType": "USER", "subjectId": "00000000-0000-4000-8000-000000000003", "reason": "SPAM", "description": "No such player"})

	// Subject previews on the admin case detail.
	subjectOf := func(caseID string) any {
		t.Helper()
		detail := requestJSON(t, http.MethodGet, base+"/admin/moderation/cases/"+caseID, admin.AccessToken, "", nil, http.StatusOK)
		subject, present := detail["subject"]
		if !present {
			t.Fatalf("case detail has no subject key: %v", detail)
		}
		return subject
	}
	if subject, _ := subjectOf(messageCase).(map[string]any); subject["kind"] != "MESSAGE" || subject["body"] != "Tin nhan bi bao cao" || subject["senderId"] != player.AccountID || subject["matchId"] != matchID || subject["moderationState"] != "VISIBLE" || subject["createdAt"] == nil {
		t.Fatalf("message subject=%v", subject)
	}
	if subject, _ := subjectOf(matchCase).(map[string]any); subject["kind"] != "MATCH" || subject["title"] != "Keo F10" || subject["hostId"] != host.AccountID || subject["status"] != "OPEN" || subject["venueName"] != "San F10" || subject["startAt"] == nil {
		t.Fatalf("match subject=%v", subject)
	}
	if subject, _ := subjectOf(userCase).(map[string]any); subject["kind"] != "USER" || subject["displayName"] != "F10 Player" {
		t.Fatalf("user subject=%v", subject)
	}
	if subject := subjectOf(goneCase); subject != nil {
		t.Fatalf("a missing subject must be null, got %v", subject)
	}

	// GET /me/moderation/cases: a target is not told about a report before an admin decides it.
	undecided := itemsOf(t, requestJSON(t, http.MethodGet, base+"/me/moderation/cases", player.AccessToken, "", nil, http.StatusOK))
	if len(undecided) != 1 || undecided[0].(map[string]any)["id"] != matchCase {
		t.Fatalf("before any decision the player sees only the case they filed: %v", undecided)
	}

	// Deciding notifies the reporter and the target, without the decision text.
	requestJSON(t, http.MethodPost, base+"/admin/moderation/cases/"+userCase+"/assign", admin.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodPost, base+"/admin/moderation/cases/"+userCase+"/decide", admin.AccessToken, "", map[string]any{"decision": "Khong du bang chung", "resolved": true}, http.StatusOK)
	requestJSON(t, http.MethodPost, base+"/admin/moderation/cases/"+messageCase+"/assign", admin.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodPost, base+"/admin/moderation/cases/"+messageCase+"/decide", admin.AccessToken, "", map[string]any{"decision": "Tin nhan vi pham, da canh cao", "resolved": false}, http.StatusOK)

	// Both roles once decided, newest first, privacy for targets.
	mine := requestJSON(t, http.MethodGet, base+"/me/moderation/cases", player.AccessToken, "", nil, http.StatusOK)
	items := itemsOf(t, mine)
	if len(items) != 3 || items[0].(map[string]any)["id"] != userCase || items[2].(map[string]any)["id"] != messageCase || mine["nextCursor"] != "" {
		t.Fatalf("player cases=%v", mine)
	}
	asReporter := caseByID(t, items, matchCase)
	if asReporter["role"] != "REPORTER" || asReporter["description"] != "Player's own words" {
		t.Fatalf("reporter view=%v", asReporter)
	}
	asTarget := caseByID(t, items, messageCase)
	if asTarget["role"] != "TARGET" || asTarget["description"] != nil || asTarget["appealed"] != false {
		t.Fatalf("target view=%v", asTarget)
	}
	for _, forbidden := range []string{"reporterId", "evidenceRef", "targetActorId", "assigneeId", "linkedCaseId"} {
		if _, present := asTarget[forbidden]; present {
			t.Fatalf("target view exposes %s: %v", forbidden, asTarget)
		}
	}
	firstPage := requestJSON(t, http.MethodGet, base+"/me/moderation/cases?limit=2", player.AccessToken, "", nil, http.StatusOK)
	secondPage := requestJSON(t, http.MethodGet, base+"/me/moderation/cases?limit=2&cursor="+stringField(t, firstPage, "nextCursor"), player.AccessToken, "", nil, http.StatusOK)
	if len(itemsOf(t, firstPage)) != 2 || len(itemsOf(t, secondPage)) != 1 || itemsOf(t, secondPage)[0].(map[string]any)["id"] != messageCase {
		t.Fatalf("pages=%v / %v", firstPage, secondPage)
	}
	if strangerCases := requestJSON(t, http.MethodGet, base+"/me/moderation/cases", manager.AccessToken, "", nil, http.StatusOK); len(itemsOf(t, strangerCases)) != 0 {
		t.Fatalf("an uninvolved account sees cases: %v", strangerCases)
	}
	for _, query := range []string{"?limit=0", "?limit=101", "?cursor=abc"} {
		if body := requestJSON(t, http.MethodGet, base+"/me/moderation/cases"+query, player.AccessToken, "", nil, http.StatusBadRequest); errorCode(t, body) != "validation_failed" {
			t.Fatalf("%s=%v", query, body)
		}
	}
	requestJSON(t, http.MethodGet, base+"/me/moderation/cases", "", "", nil, http.StatusUnauthorized)

	deliverLatestTopic(t, pool, composition, moderation.TopicCaseDecided)
	for _, session := range []testSession{host, player} {
		inbox := requestJSON(t, http.MethodGet, base+"/me/notifications", session.AccessToken, "", nil, http.StatusOK)
		found := false
		for _, item := range itemsOf(t, inbox) {
			n := item.(map[string]any)
			if n["purpose"] == "MODERATION_DECIDED" {
				found = true
				if n["actionPath"] != "/reports" || n["title"] != "Admin đã xử lý một báo cáo liên quan đến bạn" || n["body"] == "" {
					t.Fatalf("notification=%v", n)
				}
			}
		}
		if !found {
			t.Fatalf("account %s was not notified: %v", session.AccountID, inbox)
		}
	}
	decided := caseByID(t, itemsOf(t, requestJSON(t, http.MethodGet, base+"/me/moderation/cases", player.AccessToken, "", nil, http.StatusOK)), messageCase)
	until, err := time.Parse(time.RFC3339Nano, decided["appealableUntil"].(string))
	updated, _ := time.Parse(time.RFC3339Nano, decided["updatedAt"].(string))
	if err != nil || decided["decision"] != "Tin nhan vi pham, da canh cao" || decided["status"] != "DECIDED" || !until.Equal(updated.Add(7*24*time.Hour)) {
		t.Fatalf("decided target view=%v err=%v", decided, err)
	}

	// One appeal per case: once the target appeals, the reporter cannot.
	ownView := requestJSON(t, http.MethodPost, base+"/moderation/cases/"+messageCase+"/appeal", player.AccessToken, "", map[string]any{"reason": "Toi khong dong y"}, http.StatusOK)
	// The appellant gets their own view back: a target appealing must not learn who reported them.
	if ownView["role"] != "TARGET" || ownView["status"] != "REOPENED" || ownView["appealed"] != true || ownView["description"] != nil {
		t.Fatalf("appeal response=%v", ownView)
	}
	for _, forbidden := range []string{"reporterId", "evidenceRef", "targetActorId", "assigneeId"} {
		if _, present := ownView[forbidden]; present {
			t.Fatalf("appeal response exposes %s: %v", forbidden, ownView)
		}
	}
	reopened := caseByID(t, itemsOf(t, requestJSON(t, http.MethodGet, base+"/me/moderation/cases", host.AccessToken, "", nil, http.StatusOK)), messageCase)
	if reopened["role"] != "REPORTER" || reopened["status"] != "REOPENED" || reopened["appealed"] != true || reopened["appealableUntil"] != nil || reopened["description"] != "Host's private account" {
		t.Fatalf("reporter view after the target's appeal=%v", reopened)
	}
	requestJSON(t, http.MethodPost, base+"/moderation/cases/"+messageCase+"/appeal", host.AccessToken, "", map[string]any{"reason": "Toi cung muon khang nghi"}, http.StatusConflict)
}
