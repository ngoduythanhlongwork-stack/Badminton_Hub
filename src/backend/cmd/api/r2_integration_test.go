//go:build integration

package main

import (
	"context"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"badmintonhub/internal/config"
	"badmintonhub/internal/httpapi"
	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/moderation"
	"badmintonhub/internal/modules/notifications"
	"badmintonhub/internal/modules/payments"
	"badmintonhub/internal/modules/players"
	"badmintonhub/internal/modules/recommendations"
	"badmintonhub/internal/modules/venues"
	"badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/outbox"
	"badmintonhub/internal/platform/testdb"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestR2CancellationJourneyOverHTTP(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool, identity.Migrations(), players.Migrations(), venues.Migrations(), matches.Migrations(), payments.Migrations(), notifications.Migrations(), moderation.Migrations(), recommendations.Migrations())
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

	admin := registerVerifyLogin(t, server.URL, pool, composition, "r2-admin@example.com")
	host := registerVerifyLogin(t, server.URL, pool, composition, "r2-host@example.com")
	player := registerVerifyLogin(t, server.URL, pool, composition, "r2-player@example.com")
	completeOnboarding(t, server.URL, admin.AccessToken, "R2 Admin", "BEGINNER")
	completeOnboarding(t, server.URL, host.AccessToken, "R2 Host", "INTERMEDIATE")
	completeOnboarding(t, server.URL, player.AccessToken, "R2 Player", "INTERMEDIATE")
	if err = composition.routes.Identity.BootstrapAdmin(ctx, identity.BootstrapAdminRequest{AccountID: admin.AccountID, Rationale: "R2 integration bootstrap"}); err != nil {
		t.Fatal(err)
	}
	application := requestJSON(t, http.MethodPost, server.URL+"/api/v1/organizer-applications", host.AccessToken, "", map[string]any{"reason": "Tổ chức kèo có phí", "contact": "r2-host@example.com"}, http.StatusCreated)
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "Đủ điều kiện"}, http.StatusNoContent)
	venue := requestJSON(t, http.MethodPost, server.URL+"/api/v1/venues", admin.AccessToken, "", map[string]any{"name": "Sân R2", "address": "2 Nguyễn Trãi", "area": "Quận 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 2"}}, http.StatusCreated)
	venueID := stringField(t, venue, "id")
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)

	start := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	draft := map[string]any{"title": "Kèo R2", "description": "Kèo có phí", "format": "DOUBLES", "style": "SOCIAL", "rules": "Đến đúng giờ", "venueId": venueID, "court": "Court 2", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 4, "feeMinor": 80000, "currency": "VND", "joinMode": "INSTANT", "hostPlays": false, "courtAttested": true, "hostContact": "0900 000 000"}
	// A deposit or an account to pay to is refused, not silently ignored.
	for _, field := range []string{"depositMinor", "paymentRecipient"} {
		withMoney := maps.Clone(draft)
		withMoney[field] = map[string]any{"depositMinor": 30000, "paymentRecipient": "Host R2"}[field]
		requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches", host.AccessToken, "", withMoney, http.StatusBadRequest)
	}
	created := requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches", host.AccessToken, "", draft, http.StatusCreated)
	if created["feeMinor"] != float64(80000) || created["cancellationPolicyVersion"] != "MVP-2026-12-D33" {
		t.Fatalf("created=%v", created)
	}
	for _, field := range []string{"depositMinor", "paymentInstruction"} {
		if value, present := created[field]; present {
			t.Fatalf("match still carries %s=%v", field, value)
		}
	}
	matchID := stringField(t, created, "id")
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+matchID+"/publish", host.AccessToken, "", nil, http.StatusOK)
	// The fee is only shown: the player and the Host settle it themselves (D-33).
	joined := requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+matchID+"/join", player.AccessToken, "r2-join", nil, http.StatusCreated)
	if status := stringField(t, joined, "status"); status != "JOINED" {
		t.Fatalf("status=%s", status)
	}
	deliverLatestTopic(t, pool, composition, "matches.joined")
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+matchID+"/cancel", host.AccessToken, "r2-cancel", map[string]any{"reason": "Sân đóng cửa đột xuất"}, http.StatusOK)
	deliverLatestTopic(t, pool, composition, "matches.cancelled")
	titles := map[any]bool{}
	for _, raw := range itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/notifications", player.AccessToken, "", nil, http.StatusOK)) {
		titles[raw.(map[string]any)["title"]] = true
	}
	if !titles["Đã xác nhận tham gia"] || !titles["Host đã hủy kèo"] {
		t.Fatalf("player notifications=%v", titles)
	}

	assertPaymentRoutesAreGone(t, server.URL+"/api/v1", player.AccessToken, stringField(t, joined, "id"))
}

// Badminton Hub keeps no record of money between players and Hosts (D-33), so
// nothing may answer on the old payment routes, not even a sign-in challenge,
// and a report cannot point at a payment.
func assertPaymentRoutesAreGone(t *testing.T, base, token, participationID string) {
	t.Helper()
	const id = "10000000-0000-4000-8000-000000000001"
	for _, route := range []struct{ method, path string }{
		{http.MethodGet, "/participations/" + participationID + "/payment-obligations"},
		{http.MethodGet, "/participations/" + participationID + "/payment-ledger"},
		{http.MethodPost, "/payment-obligations/" + id + "/transfer-reports"},
		{http.MethodPost, "/transfer-reports/" + id + "/acknowledge"},
		{http.MethodPost, "/transfer-reports/" + id + "/not-found"},
		{http.MethodGet, "/me/transfer-reports"},
		{http.MethodGet, "/me/refunds"},
		{http.MethodPost, "/refunds/" + id + "/report-sent"},
		{http.MethodPost, "/refunds/" + id + "/confirm"},
		{http.MethodPost, "/refunds/" + id + "/dispute"},
	} {
		if status, _ := malformedRequest(t, route.method, base+route.path, token); status != http.StatusNotFound {
			t.Errorf("%s %s: status=%d, want 404", route.method, route.path, status)
		}
		if status, _ := malformedRequest(t, route.method, base+route.path, ""); status != http.StatusNotFound {
			t.Errorf("%s %s as a guest: status=%d, want 404", route.method, route.path, status)
		}
	}
	requestJSON(t, http.MethodPost, base+"/moderation/reports", token, "", map[string]any{"subjectType": "PAYMENT", "subjectId": id, "reason": "FRAUD", "description": "Báo cáo khoản tiền"}, http.StatusBadRequest)
}

func deliverLatestTopic(t *testing.T, pool *pgxpool.Pool, composition r1Composition, topic string) {
	t.Helper()
	var message outbox.Message
	if err := pool.QueryRow(context.Background(), `SELECT id,topic,payload,idempotency_key,occurred_at FROM platform.outbox_messages WHERE topic=$1 ORDER BY occurred_at DESC,id DESC LIMIT 1`, topic).Scan(&message.ID, &message.Topic, &message.Payload, &message.IdempotencyKey, &message.OccurredAt); err != nil {
		t.Fatal(err)
	}
	handler := composition.handlers[topic]
	if handler == nil {
		t.Fatalf("handler missing for %s", topic)
	}
	if err := handler(context.Background(), message); err != nil {
		t.Fatalf("deliver %s: %v", topic, err)
	}
}
