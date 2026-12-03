//go:build integration

package main

import (
	"context"
	"encoding/base64"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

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

func itemsOf(t *testing.T, body map[string]any) []any {
	t.Helper()
	items, ok := body["items"].([]any)
	if !ok {
		t.Fatalf("items missing from %v", body)
	}
	return items
}

// Seven accounts are registered here; registration is limited to ten per hour
// per source, so keep this test below that budget.
func TestAdminAPIsOverHTTP(t *testing.T) {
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

	admin := registerVerifyLogin(t, server.URL, pool, composition, "adm-admin@example.com")
	applicants := []testSession{
		registerVerifyLogin(t, server.URL, pool, composition, "adm-a1@example.com"),
		registerVerifyLogin(t, server.URL, pool, composition, "adm-a2@example.com"),
		registerVerifyLogin(t, server.URL, pool, composition, "adm-a3@example.com"),
	}
	player := registerVerifyLogin(t, server.URL, pool, composition, "adm-player@example.com")
	reporter := registerVerifyLogin(t, server.URL, pool, composition, "adm-reporter@example.com")
	completeOnboarding(t, server.URL, admin.AccessToken, "Adm Admin", "BEGINNER")
	for i, applicant := range applicants {
		completeOnboarding(t, server.URL, applicant.AccessToken, "Adm Applicant "+string(rune('A'+i)), "INTERMEDIATE")
	}
	completeOnboarding(t, server.URL, player.AccessToken, "Adm Player", "INTERMEDIATE")
	completeOnboarding(t, server.URL, reporter.AccessToken, "Adm Reporter", "INTERMEDIATE")
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "admin api bootstrap"}); err != nil {
		t.Fatal(err)
	}

	// Organizer applications: pagination and filtering.
	applicationIDs := make([]string, 0, 3)
	for i, applicant := range applicants {
		created := requestJSON(t, http.MethodPost, base+"/organizer-applications", applicant.AccessToken, "", map[string]any{"reason": "admin queue " + string(rune('a'+i)), "contact": "adm@example.com"}, http.StatusCreated)
		applicationIDs = append(applicationIDs, stringField(t, created, "id"))
	}
	page1 := requestJSON(t, http.MethodGet, base+"/admin/organizer-applications?status=PENDING&limit=2", admin.AccessToken, "", nil, http.StatusOK)
	if len(itemsOf(t, page1)) != 2 {
		t.Fatalf("page1=%v", page1)
	}
	next := stringField(t, page1, "nextCursor")
	page2 := requestJSON(t, http.MethodGet, base+"/admin/organizer-applications?status=PENDING&limit=2&cursor="+next, admin.AccessToken, "", nil, http.StatusOK)
	if len(itemsOf(t, page2)) != 1 || page2["nextCursor"] != "" {
		t.Fatalf("page2=%v", page2)
	}
	seen := map[string]bool{}
	for _, page := range []map[string]any{page1, page2} {
		for _, item := range itemsOf(t, page) {
			seen[item.(map[string]any)["id"].(string)] = true
		}
	}
	for _, id := range applicationIDs {
		if !seen[id] {
			t.Fatalf("application %s missing from pages", id)
		}
	}
	requestJSON(t, http.MethodPost, base+"/admin/organizer-applications/"+applicationIDs[0]+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "eligible"}, http.StatusNoContent)
	approved := requestJSON(t, http.MethodGet, base+"/admin/organizer-applications?status=APPROVED", admin.AccessToken, "", nil, http.StatusOK)
	if got := itemsOf(t, approved); len(got) != 1 || got[0].(map[string]any)["id"] != applicationIDs[0] || got[0].(map[string]any)["status"] != "APPROVED" {
		t.Fatalf("approved=%v", approved)
	}
	garbage := requestJSON(t, http.MethodGet, base+"/admin/organizer-applications?cursor=abc", admin.AccessToken, "", nil, http.StatusBadRequest)
	if errorCode(t, garbage) != "validation_failed" {
		t.Fatalf("garbage cursor=%v", garbage)
	}
	requestJSON(t, http.MethodGet, base+"/admin/organizer-applications?limit=0", admin.AccessToken, "", nil, http.StatusBadRequest)
	for _, bad := range []string{"\x00", "\xff"} {
		tampered := base64.RawURLEncoding.EncodeToString([]byte("2026-12-02T10:30:15Z|" + bad))
		body := requestJSON(t, http.MethodGet, base+"/admin/organizer-applications?cursor="+tampered, admin.AccessToken, "", nil, http.StatusBadRequest)
		if errorCode(t, body) != "validation_failed" {
			t.Fatalf("tampered cursor=%v", body)
		}
	}

	// Moderation cases.
	caseA := requestJSON(t, http.MethodPost, base+"/moderation/reports", reporter.AccessToken, "", map[string]any{"subjectType": "USER", "subjectId": applicants[0].AccountID, "reason": "SPAM", "description": "case a"}, http.StatusCreated)
	caseB := requestJSON(t, http.MethodPost, base+"/moderation/reports", reporter.AccessToken, "", map[string]any{"subjectType": "USER", "subjectId": applicants[1].AccountID, "reason": "SPAM", "description": "case b"}, http.StatusCreated)
	caseAID := stringField(t, caseA, "id")
	caseBID := stringField(t, caseB, "id")
	requestJSON(t, http.MethodPost, base+"/admin/moderation/cases/"+caseAID+"/assign", admin.AccessToken, "", nil, http.StatusOK)
	all := requestJSON(t, http.MethodGet, base+"/admin/moderation/cases", admin.AccessToken, "", nil, http.StatusOK)
	if len(itemsOf(t, all)) != 2 {
		t.Fatalf("cases=%v", all)
	}
	submitted := requestJSON(t, http.MethodGet, base+"/admin/moderation/cases?status=SUBMITTED", admin.AccessToken, "", nil, http.StatusOK)
	if got := itemsOf(t, submitted); len(got) != 1 || got[0].(map[string]any)["id"] != caseBID {
		t.Fatalf("submitted=%v", submitted)
	}
	casePage := requestJSON(t, http.MethodGet, base+"/admin/moderation/cases?limit=1", admin.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodGet, base+"/admin/moderation/cases?limit=1&cursor="+stringField(t, casePage, "nextCursor"), admin.AccessToken, "", nil, http.StatusOK)
	garbage = requestJSON(t, http.MethodGet, base+"/admin/moderation/cases?cursor=abc", admin.AccessToken, "", nil, http.StatusBadRequest)
	if errorCode(t, garbage) != "validation_failed" {
		t.Fatalf("garbage cursor=%v", garbage)
	}
	detail := requestJSON(t, http.MethodGet, base+"/admin/moderation/cases/"+caseAID, admin.AccessToken, "", nil, http.StatusOK)
	caseBody, _ := detail["case"].(map[string]any)
	auditEntries, _ := detail["audit"].([]any)
	if caseBody["id"] != caseAID || len(auditEntries) != 1 || auditEntries[0].(map[string]any)["action"] != "ASSIGN" {
		t.Fatalf("detail=%v", detail)
	}
	missing := requestJSON(t, http.MethodGet, base+"/admin/moderation/cases/00000000-0000-0000-0000-000000000001", admin.AccessToken, "", nil, http.StatusNotFound)
	if errorCode(t, missing) != "not_found" {
		t.Fatalf("missing=%v", missing)
	}

	// Venues including unpublished ones.
	venue := requestJSON(t, http.MethodPost, base+"/venues", admin.AccessToken, "", map[string]any{"name": "San Draft"}, http.StatusCreated)
	venueID := stringField(t, venue, "id")
	drafts := requestJSON(t, http.MethodGet, base+"/admin/venues?status=DRAFT", admin.AccessToken, "", nil, http.StatusOK)
	if got := itemsOf(t, drafts); len(got) != 1 || got[0].(map[string]any)["id"] != venueID {
		t.Fatalf("drafts=%v", drafts)
	}
	if public := requestJSON(t, http.MethodGet, base+"/venues", "", "", nil, http.StatusOK); len(itemsOf(t, public)) != 0 {
		t.Fatalf("public=%v", public)
	}
	garbage = requestJSON(t, http.MethodGet, base+"/admin/venues?cursor=abc", admin.AccessToken, "", nil, http.StatusBadRequest)
	if errorCode(t, garbage) != "validation_failed" {
		t.Fatalf("garbage cursor=%v", garbage)
	}

	// A plain player is forbidden everywhere.
	for _, route := range []struct{ method, path string }{
		{http.MethodGet, "/admin/organizer-applications"},
		{http.MethodPost, "/admin/accounts/" + reporter.AccountID + "/state"},
		{http.MethodGet, "/admin/moderation/cases"},
		{http.MethodGet, "/admin/moderation/cases/" + caseAID},
		{http.MethodGet, "/admin/venues"},
	} {
		var body any
		if route.method == http.MethodPost {
			body = map[string]any{"state": "SUSPENDED", "rationale": "nope"}
		}
		denied := requestJSON(t, route.method, base+route.path, player.AccessToken, "", body, http.StatusForbidden)
		if errorCode(t, denied) != "forbidden" {
			t.Fatalf("%s %s=%v", route.method, route.path, denied)
		}
	}

	// Account state.
	self := requestJSON(t, http.MethodPost, base+"/admin/accounts/"+admin.AccountID+"/state", admin.AccessToken, "", map[string]any{"state": "SUSPENDED", "rationale": "self"}, http.StatusBadRequest)
	if errorCode(t, self) != "validation_failed" {
		t.Fatalf("self suspend=%v", self)
	}
	requestJSON(t, http.MethodGet, base+"/me", player.AccessToken, "", nil, http.StatusOK)
	requestJSON(t, http.MethodPost, base+"/admin/accounts/"+player.AccountID+"/state", admin.AccessToken, "", map[string]any{"state": "SUSPENDED", "rationale": "abuse"}, http.StatusNoContent)
	requestJSON(t, http.MethodGet, base+"/me", player.AccessToken, "", nil, http.StatusUnauthorized)
	requestJSON(t, http.MethodPost, base+"/admin/accounts/"+reporter.AccountID+"/state", admin.AccessToken, "", map[string]any{"state": "BOGUS", "rationale": "x"}, http.StatusBadRequest)
}
