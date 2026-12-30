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

func TestR2PaidCancellationJourneyOverHTTP(t *testing.T) {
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
	application := requestJSON(t, http.MethodPost, server.URL+"/api/v1/organizer-applications", host.AccessToken, "", map[string]any{"reason": "Tổ chức kèo có cọc", "contact": "r2-host@example.com"}, http.StatusCreated)
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/admin/organizer-applications/"+stringField(t, application, "id")+"/review", admin.AccessToken, "", map[string]any{"decision": "APPROVED", "rationale": "Đủ điều kiện"}, http.StatusNoContent)
	venue := requestJSON(t, http.MethodPost, server.URL+"/api/v1/venues", admin.AccessToken, "", map[string]any{"name": "Sân R2", "address": "2 Nguyễn Trãi", "area": "Quận 1", "timeZone": "Asia/Ho_Chi_Minh", "latitude": 10.77, "longitude": 106.69, "openingHours": []string{"06:00-22:00"}, "courts": []string{"Court 2"}}, http.StatusCreated)
	venueID := stringField(t, venue, "id")
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/venues/"+venueID+"/publish", admin.AccessToken, "", nil, http.StatusOK)

	start := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	created := requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches", host.AccessToken, "", map[string]any{"title": "Kèo R2", "description": "Kèo có cọc", "format": "DOUBLES", "style": "SOCIAL", "rules": "Đến đúng giờ", "venueId": venueID, "court": "Court 2", "startAt": start, "endAt": start.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 4, "feeMinor": 100000, "depositMinor": 30000, "currency": "VND", "paymentRecipient": "Host R2", "paymentInstructions": "Chuyển khoản với mã lượt", "paymentInstructionVersion": 1, "joinMode": "INSTANT", "hostPlays": false, "courtAttested": true, "hostContact": "0900 000 000"}, http.StatusCreated)
	matchID := stringField(t, created, "id")
	// Only the Host sees the payment instruction on the match (to edit the draft
	// and review it); players get it from their obligations, guests never.
	assertPaymentInstruction(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/matches/"+matchID, host.AccessToken, "", nil, http.StatusOK), true)
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+matchID+"/publish", host.AccessToken, "", nil, http.StatusOK)
	assertPaymentInstruction(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/matches/"+matchID, host.AccessToken, "", nil, http.StatusOK), true)
	assertPaymentInstruction(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/matches/"+matchID, player.AccessToken, "", nil, http.StatusOK), false)
	assertPaymentInstruction(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/matches/"+matchID, "", "", nil, http.StatusOK), false)
	for _, token := range []string{"", host.AccessToken} {
		listed := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/matches", token, "", nil, http.StatusOK))
		if len(listed) == 0 {
			t.Fatal("published match missing from the list")
		}
		for _, raw := range listed {
			assertPaymentInstruction(t, raw.(map[string]any), false)
		}
	}
	joined := requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+matchID+"/join", player.AccessToken, "r2-paid-join", nil, http.StatusCreated)
	if status := stringField(t, joined, "status"); status != "AWAITING_PAYMENT" {
		t.Fatalf("status=%s", status)
	}
	participationID := stringField(t, joined, "id")
	deliverLatestTopic(t, pool, composition, "matches.payment-required")
	obligations := requestJSON(t, http.MethodGet, server.URL+"/api/v1/participations/"+participationID+"/payment-obligations", player.AccessToken, "", nil, http.StatusOK)
	items := obligations["items"].([]any)
	var depositID string
	for _, raw := range items {
		item := raw.(map[string]any)
		if item["purpose"] == "MATCH_DEPOSIT" {
			depositID = item["id"].(string)
		}
	}
	if depositID == "" {
		t.Fatal("deposit obligation missing")
	}
	report := requestJSON(t, http.MethodPost, server.URL+"/api/v1/payment-obligations/"+depositID+"/transfer-reports", player.AccessToken, "r2-report", map[string]any{"amountMinor": 30000, "claimedAt": time.Now().UTC(), "reference": "R2-FT-001"}, http.StatusCreated)
	deliverLatestTopic(t, pool, composition, "payments.transfer-reported")
	reportID := stringField(t, report, "id")
	// The Host finds the report to acknowledge without opening each participant's ledger.
	incoming := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/transfer-reports", host.AccessToken, "", nil, http.StatusOK))
	if len(incoming) != 1 {
		t.Fatalf("host incoming reports=%v", incoming)
	}
	item := incoming[0].(map[string]any)
	if item["id"] != reportID || item["obligationId"] != depositID || item["participationId"] != participationID || item["matchId"] != matchID || item["payerId"] != player.AccountID || item["purpose"] != "MATCH_DEPOSIT" || item["obligationAmountMinor"] != float64(30000) || item["currency"] != "VND" || item["amountMinor"] != float64(30000) || item["reference"] != "R2-FT-001" || item["status"] != "SUBMITTED" {
		t.Fatalf("host incoming report=%v", item)
	}
	if mine := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/transfer-reports", player.AccessToken, "", nil, http.StatusOK)); len(mine) != 0 {
		t.Fatalf("player saw incoming reports %v", mine)
	}
	requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/transfer-reports", "", "", nil, http.StatusUnauthorized)
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/transfer-reports/"+reportID+"/acknowledge", host.AccessToken, "r2-ack", map[string]any{"amountReceivedMinor": 30000}, http.StatusOK)
	if pending := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/transfer-reports", host.AccessToken, "", nil, http.StatusOK)); len(pending) != 0 {
		t.Fatalf("acknowledged report still pending: %v", pending)
	}
	if done := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/transfer-reports?status=ACKNOWLEDGED&matchId="+matchID, host.AccessToken, "", nil, http.StatusOK)); len(done) != 1 || done[0].(map[string]any)["id"] != reportID {
		t.Fatalf("acknowledged reports=%v", done)
	}
	deliverLatestTopic(t, pool, composition, "payments.deposit-satisfied")
	var participationStatus string
	if err = pool.QueryRow(ctx, `SELECT status FROM matches.participations WHERE id=$1`, participationID).Scan(&participationStatus); err != nil || participationStatus != "JOINED" {
		t.Fatalf("participation=%s error=%v", participationStatus, err)
	}
	deliverLatestTopic(t, pool, composition, "matches.joined")
	notificationList := requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/notifications", player.AccessToken, "", nil, http.StatusOK)
	if len(notificationList["items"].([]any)) == 0 {
		t.Fatal("join notification missing")
	}
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+matchID+"/cancel", host.AccessToken, "r2-cancel", map[string]any{"reason": "Sân đóng cửa đột xuất"}, http.StatusOK)
	deliverLatestTopic(t, pool, composition, "matches.cancelled")
	refundList := requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/refunds", player.AccessToken, "", nil, http.StatusOK)
	refundItems := refundList["items"].([]any)
	if len(refundItems) != 1 || refundItems[0].(map[string]any)["status"] != "DUE" {
		t.Fatalf("refunds=%v", refundItems)
	}
	// One refund, two sides: the player is owed the money (PAYER), the Host
	// must send it back (PAYEE), and both see who pays whom.
	playerRefund := refundItems[0].(map[string]any)
	refundID := stringField(t, playerRefund, "id")
	assertRefundSide(t, playerRefund, "PAYER", player.AccountID, host.AccountID)
	hostRefunds := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/refunds", host.AccessToken, "", nil, http.StatusOK))
	if len(hostRefunds) != 1 || hostRefunds[0].(map[string]any)["id"] != refundID {
		t.Fatalf("host refunds=%v", hostRefunds)
	}
	assertRefundSide(t, hostRefunds[0].(map[string]any), "PAYEE", player.AccountID, host.AccountID)
	for _, side := range []struct {
		token, role string
	}{{player.AccessToken, "PAYER"}, {host.AccessToken, "PAYEE"}} {
		ledger := requestJSON(t, http.MethodGet, server.URL+"/api/v1/participations/"+participationID+"/payment-ledger", side.token, "", nil, http.StatusOK)
		ledgerRefunds := ledger["refunds"].([]any)
		if len(ledgerRefunds) != 1 {
			t.Fatalf("ledger refunds=%v", ledgerRefunds)
		}
		assertRefundSide(t, ledgerRefunds[0].(map[string]any), side.role, player.AccountID, host.AccountID)
	}
	sent := requestJSON(t, http.MethodPost, server.URL+"/api/v1/refunds/"+refundID+"/report-sent", host.AccessToken, "r2-refund-sent", map[string]any{"amountMinor": 30000, "sentAt": time.Now().UTC(), "reference": "R2-RF-001"}, http.StatusOK)
	assertRefundSide(t, sent, "PAYEE", player.AccountID, host.AccountID)
	confirmed := requestJSON(t, http.MethodPost, server.URL+"/api/v1/refunds/"+refundID+"/confirm", player.AccessToken, "r2-refund-confirm", nil, http.StatusOK)
	assertRefundSide(t, confirmed, "PAYER", player.AccountID, host.AccountID)

	// A match with a fee but no deposit joins the player at once, with no hold.
	// Reporting a transfer on it must not fail the transfer-reported delivery
	// (it used to answer "not found", retry and dead-letter).
	feeStart := start.Add(48 * time.Hour)
	feeOnly := requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches", host.AccessToken, "", map[string]any{"title": "Kèo R2 chỉ thu phí", "description": "Kèo thu phí, không cọc", "format": "DOUBLES", "style": "SOCIAL", "rules": "Đến đúng giờ", "venueId": venueID, "court": "Court 2", "startAt": feeStart, "endAt": feeStart.Add(2 * time.Hour), "minLevel": 2, "maxLevel": 5, "capacity": 4, "feeMinor": 80000, "depositMinor": 0, "currency": "VND", "paymentRecipient": "Host R2", "paymentInstructions": "Chuyển khoản với mã lượt", "paymentInstructionVersion": 1, "joinMode": "INSTANT", "hostPlays": false, "courtAttested": true, "hostContact": "0900 000 000"}, http.StatusCreated)
	feeOnlyMatchID := stringField(t, feeOnly, "id")
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+feeOnlyMatchID+"/publish", host.AccessToken, "", nil, http.StatusOK)
	feeJoin := requestJSON(t, http.MethodPost, server.URL+"/api/v1/matches/"+feeOnlyMatchID+"/join", player.AccessToken, "r2-fee-join", nil, http.StatusCreated)
	if status := stringField(t, feeJoin, "status"); status != "JOINED" {
		t.Fatalf("fee-only join status=%s", status)
	}
	feeParticipationID := stringField(t, feeJoin, "id")
	deliverLatestTopic(t, pool, composition, "matches.payment-required")
	feeObligations := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/participations/"+feeParticipationID+"/payment-obligations", player.AccessToken, "", nil, http.StatusOK))
	if len(feeObligations) != 1 || feeObligations[0].(map[string]any)["purpose"] != "MATCH_PAYMENT" {
		t.Fatalf("fee-only obligations=%v", feeObligations)
	}
	feeObligationID := stringField(t, feeObligations[0].(map[string]any), "id")
	requestJSON(t, http.MethodPost, server.URL+"/api/v1/payment-obligations/"+feeObligationID+"/transfer-reports", player.AccessToken, "r2-fee-report", map[string]any{"amountMinor": 80000, "claimedAt": time.Now().UTC(), "reference": "R2-FT-002"}, http.StatusCreated)
	deliverLatestTopic(t, pool, composition, "payments.transfer-reported")
	if err = pool.QueryRow(ctx, `SELECT status FROM matches.participations WHERE id=$1`, feeParticipationID).Scan(&participationStatus); err != nil || participationStatus != "JOINED" {
		t.Fatalf("fee-only participation=%s error=%v", participationStatus, err)
	}
	feeReports := itemsOf(t, requestJSON(t, http.MethodGet, server.URL+"/api/v1/me/transfer-reports?matchId="+feeOnlyMatchID, host.AccessToken, "", nil, http.StatusOK))
	if len(feeReports) != 1 || feeReports[0].(map[string]any)["purpose"] != "MATCH_PAYMENT" || feeReports[0].(map[string]any)["obligationAmountMinor"] != float64(80000) {
		t.Fatalf("fee-only incoming reports=%v", feeReports)
	}
}

func assertRefundSide(t *testing.T, refund map[string]any, role, payerID, payeeID string) {
	t.Helper()
	if refund["role"] != role || refund["payerId"] != payerID || refund["payeeId"] != payeeID {
		t.Fatalf("refund role=%v payerId=%v payeeId=%v, want %s %s %s", refund["role"], refund["payerId"], refund["payeeId"], role, payerID, payeeID)
	}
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

func assertPaymentInstruction(t *testing.T, match map[string]any, want bool) {
	t.Helper()
	instruction, present := match["paymentInstruction"]
	if !want {
		if present {
			t.Fatalf("match %v exposed paymentInstruction %v", match["id"], instruction)
		}
		return
	}
	value, ok := instruction.(map[string]any)
	if !ok || value["recipient"] != "Host R2" || value["instructions"] != "Chuyển khoản với mã lượt" || value["version"] != float64(1) {
		t.Fatalf("match %v paymentInstruction=%v", match["id"], instruction)
	}
}
