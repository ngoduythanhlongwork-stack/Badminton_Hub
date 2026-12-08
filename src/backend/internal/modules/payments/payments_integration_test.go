//go:build integration

package payments

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/outbox"
	"badmintonhub/internal/platform/testdb"
)

type fakeSettlement struct {
	reports       int
	confirmations int
	joined        bool
}

func (f *fakeSettlement) ApplyTransferReport(context.Context, string, string, time.Time) error {
	f.reports++
	return nil
}
func (f *fakeSettlement) ConfirmPayment(context.Context, string, string, time.Time) (bool, error) {
	f.confirmations++
	return f.joined, nil
}

func integrationService(t *testing.T, now time.Time) (*Service, *fakeSettlement) {
	t.Helper()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Catalog())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(context.Background()); err != nil {
		t.Fatal(err)
	}
	settlement := &fakeSettlement{joined: true}
	service, err := NewService(pool, settlement, clock.Fixed{Time: now})
	if err != nil {
		t.Fatal(err)
	}
	return service, settlement
}

func deliverPaymentRequired(t *testing.T, service *Service, event PaymentRequiredEvent) {
	t.Helper()
	payload, err := json.Marshal(event)
	if err != nil {
		t.Fatal(err)
	}
	if err = service.PaymentRequiredHandler()(context.Background(), outbox.Message{ID: event.EventID, Payload: payload}); err != nil {
		t.Fatal(err)
	}
}

func TestTransferReportsReceiptsAndOverpaymentRemainDistinct(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service, settlement := integrationService(t, now)
	event := PaymentRequiredEvent{EventID: "pay-event-1", ParticipationID: "10000000-0000-4000-8000-000000000001", MatchID: "20000000-0000-4000-8000-000000000001", PayerID: "30000000-0000-4000-8000-000000000001", PayeeID: "40000000-0000-4000-8000-000000000001", FeeMinor: 100_000, DepositMinor: 30_000, Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản", PolicyVersion: "MVP-2026-10-D15", InstructionVersion: 1, HoldExpiresAt: now.Add(30 * time.Minute), MatchStartAt: now.Add(4 * time.Hour), OccurredAt: now}
	deliverPaymentRequired(t, service, event)
	deliverPaymentRequired(t, service, event)
	obligations, err := service.Obligations(context.Background(), event.PayerID, event.ParticipationID)
	if err != nil || len(obligations) != 2 {
		t.Fatalf("obligations=%+v error=%v", obligations, err)
	}
	if _, err = service.Obligations(context.Background(), "50000000-0000-4000-8000-000000000001", event.ParticipationID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("privacy error=%v", err)
	}
	var deposit Obligation
	for _, item := range obligations {
		if item.Purpose == "MATCH_DEPOSIT" {
			deposit = item
		}
	}
	first, err := service.ReportTransfer(context.Background(), ReportTransferRequest{ActorID: event.PayerID, ObligationID: deposit.ID, IdempotencyKey: "report-1", AmountMinor: 15_000, ClaimedAt: now, Reference: "FT-1"})
	if err != nil {
		t.Fatal(err)
	}
	ledger, err := service.Ledger(context.Background(), event.PayeeID, event.ParticipationID)
	if err != nil || len(ledger.Reports) != 1 || ledger.Reports[0].ID != first.ID {
		t.Fatalf("host ledger=%+v error=%v", ledger, err)
	}
	if settlement.reports != 0 {
		t.Fatal("report changed match before durable event delivery")
	}
	reportPayload, _ := json.Marshal(map[string]any{"participationId": event.ParticipationID, "playerId": event.PayerID, "occurredAt": now})
	if err = service.TransferReportedHandler()(context.Background(), outbox.Message{Payload: reportPayload}); err != nil {
		t.Fatal(err)
	}
	if settlement.reports != 1 {
		t.Fatalf("report calls=%d", settlement.reports)
	}
	receipt1, err := service.Acknowledge(context.Background(), AcknowledgeRequest{ActorID: event.PayeeID, ReportID: first.ID, IdempotencyKey: "ack-1", AmountReceivedMinor: 15_000})
	if err != nil {
		t.Fatal(err)
	}
	retry, err := service.Acknowledge(context.Background(), AcknowledgeRequest{ActorID: event.PayeeID, ReportID: first.ID, IdempotencyKey: "ack-1", AmountReceivedMinor: 15_000})
	if err != nil || retry.ID != receipt1.ID {
		t.Fatalf("retry=%+v error=%v", retry, err)
	}
	second, err := service.ReportTransfer(context.Background(), ReportTransferRequest{ActorID: event.PayerID, ObligationID: deposit.ID, IdempotencyKey: "report-2", AmountMinor: 15_000, ClaimedAt: now.Add(time.Minute), Reference: "FT-2"})
	if err != nil {
		t.Fatal(err)
	}
	receipt2, err := service.Acknowledge(context.Background(), AcknowledgeRequest{ActorID: event.PayeeID, ReportID: second.ID, IdempotencyKey: "ack-2", AmountReceivedMinor: 15_000})
	if err != nil || receipt2.ID == receipt1.ID {
		t.Fatalf("second receipt=%+v error=%v", receipt2, err)
	}
	var status string
	if err = service.pool.QueryRow(context.Background(), `SELECT status FROM payments.obligations WHERE id=$1`, deposit.ID).Scan(&status); err != nil || status != "SATISFIED" {
		t.Fatalf("status=%s error=%v", status, err)
	}
	third, err := service.ReportTransfer(context.Background(), ReportTransferRequest{ActorID: event.PayerID, ObligationID: deposit.ID, IdempotencyKey: "report-3", AmountMinor: 10_000, ClaimedAt: now.Add(2 * time.Minute), Reference: "FT-3"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.Acknowledge(context.Background(), AcknowledgeRequest{ActorID: event.PayeeID, ReportID: third.ID, IdempotencyKey: "ack-3", AmountReceivedMinor: 10_000}); err != nil {
		t.Fatal(err)
	}
	var overpayment int64
	if err = service.pool.QueryRow(context.Background(), `SELECT amount_minor FROM payments.refunds WHERE source_kind='OVERPAYMENT'`).Scan(&overpayment); err != nil || overpayment != 10_000 {
		t.Fatalf("overpayment=%d error=%v", overpayment, err)
	}
}

func TestLateDepositCreatesRefundAndNeverClaimsJoined(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service, settlement := integrationService(t, now)
	settlement.joined = false
	event := PaymentRequiredEvent{EventID: "pay-event-late", ParticipationID: "60000000-0000-4000-8000-000000000001", MatchID: "61000000-0000-4000-8000-000000000001", PayerID: "62000000-0000-4000-8000-000000000001", PayeeID: "63000000-0000-4000-8000-000000000001", FeeMinor: 30_000, DepositMinor: 30_000, Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản", PolicyVersion: "MVP-2026-10-D15", InstructionVersion: 1, HoldExpiresAt: now.Add(30 * time.Minute), MatchStartAt: now.Add(time.Hour), OccurredAt: now}
	deliverPaymentRequired(t, service, event)
	obligations, _ := service.Obligations(context.Background(), event.PayerID, event.ParticipationID)
	report, err := service.ReportTransfer(context.Background(), ReportTransferRequest{ActorID: event.PayerID, ObligationID: obligations[0].ID, IdempotencyKey: "late-report", AmountMinor: 30_000, ClaimedAt: now, Reference: "LATE"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.Acknowledge(context.Background(), AcknowledgeRequest{ActorID: event.PayeeID, ReportID: report.ID, IdempotencyKey: "late-ack", AmountReceivedMinor: 30_000}); err != nil {
		t.Fatal(err)
	}
	payload, _ := json.Marshal(map[string]any{"eventId": "deposit-satisfied:" + obligations[0].ID, "participationId": event.ParticipationID, "hostId": event.PayeeID, "occurredAt": now.Add(31 * time.Minute)})
	if err = service.DepositSatisfiedHandler()(context.Background(), outbox.Message{Payload: payload}); err != nil {
		t.Fatal(err)
	}
	if settlement.confirmations != 1 {
		t.Fatalf("confirmations=%d", settlement.confirmations)
	}
	refunds, err := service.Refunds(context.Background(), event.PayerID)
	if err != nil || len(refunds) != 1 || refunds[0].AmountMinor != 30_000 || refunds[0].SourceKind != "LATE_MONEY" {
		t.Fatalf("refunds=%+v error=%v", refunds, err)
	}
}

// A Host has to find the transfers players say they sent before they can
// acknowledge them. The list must show only reports where the caller is the
// payee: a player must never see another player's reports through it, and one
// Host must never see another Host's incoming money.
func TestPayeeTransferReportsListOnlyTheCallersIncomingReports(t *testing.T) {
	ctx := context.Background()
	now := time.Now().UTC().Truncate(time.Second)
	service, settlement := integrationService(t, now)
	at := func(offset time.Duration) *Service {
		other, err := NewService(service.pool, settlement, clock.Fixed{Time: now.Add(offset)})
		if err != nil {
			t.Fatal(err)
		}
		return other
	}
	const (
		host          = "a1000000-0000-4000-8000-000000000001"
		unrelatedHost = "a2000000-0000-4000-8000-000000000001"
		player        = "a3000000-0000-4000-8000-000000000001"
		secondPlayer  = "a4000000-0000-4000-8000-000000000001"
		depositMatch  = "a5000000-0000-4000-8000-000000000001"
		feeOnlyMatch  = "a6000000-0000-4000-8000-000000000001"
		otherMatch    = "a7000000-0000-4000-8000-000000000001"
	)
	base := PaymentRequiredEvent{Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản", PolicyVersion: "MVP-2026-10-D15", InstructionVersion: 1, HoldExpiresAt: now.Add(30 * time.Minute), MatchStartAt: now.Add(4 * time.Hour), OccurredAt: now}
	obligationFor := func(eventID, participationID, matchID, payer, payee string, fee, deposit int64, purpose string) Obligation {
		t.Helper()
		event := base
		event.EventID, event.ParticipationID, event.MatchID, event.PayerID, event.PayeeID, event.FeeMinor, event.DepositMinor = eventID, participationID, matchID, payer, payee, fee, deposit
		deliverPaymentRequired(t, service, event)
		items, err := service.Obligations(ctx, payer, participationID)
		if err != nil {
			t.Fatal(err)
		}
		for _, item := range items {
			if item.Purpose == purpose {
				return item
			}
		}
		t.Fatalf("no %s obligation in %+v", purpose, items)
		return Obligation{}
	}
	deposit := obligationFor("payee-list-1", "a8000000-0000-4000-8000-000000000001", depositMatch, player, host, 100_000, 30_000, "MATCH_DEPOSIT")
	feeOnly := obligationFor("payee-list-2", "a8000000-0000-4000-8000-000000000002", feeOnlyMatch, secondPlayer, host, 50_000, 0, "MATCH_PAYMENT")
	elsewhere := obligationFor("payee-list-3", "a8000000-0000-4000-8000-000000000003", otherMatch, player, unrelatedHost, 40_000, 0, "MATCH_PAYMENT")

	first, err := at(0).ReportTransfer(ctx, ReportTransferRequest{ActorID: player, ObligationID: deposit.ID, IdempotencyKey: "payee-r1", AmountMinor: 30_000, ClaimedAt: now, Reference: "FT-P1"})
	if err != nil {
		t.Fatal(err)
	}
	second, err := at(time.Minute).ReportTransfer(ctx, ReportTransferRequest{ActorID: secondPlayer, ObligationID: feeOnly.ID, IdempotencyKey: "payee-r2", AmountMinor: 50_000, ClaimedAt: now, Reference: "FT-P2"})
	if err != nil {
		t.Fatal(err)
	}
	third, err := at(2*time.Minute).ReportTransfer(ctx, ReportTransferRequest{ActorID: player, ObligationID: elsewhere.ID, IdempotencyKey: "payee-r3", AmountMinor: 40_000, ClaimedAt: now, Reference: "FT-P3"})
	if err != nil {
		t.Fatal(err)
	}
	list := func(filter PayeeTransferReportFilter) []PayeeTransferReport {
		t.Helper()
		items, listErr := service.PayeeTransferReports(ctx, filter)
		if listErr != nil {
			t.Fatalf("filter=%+v error=%v", filter, listErr)
		}
		return items
	}
	ids := func(items []PayeeTransferReport) []string {
		result := make([]string, len(items))
		for i, item := range items {
			result[i] = item.ID
		}
		return result
	}
	same := func(got []PayeeTransferReport, want ...string) bool {
		gotIDs := ids(got)
		if len(gotIDs) != len(want) {
			return false
		}
		for i := range want {
			if gotIDs[i] != want[i] {
				return false
			}
		}
		return true
	}

	hostItems := list(PayeeTransferReportFilter{ActorID: host})
	if !same(hostItems, second.ID, first.ID) {
		t.Fatalf("host default list=%v, want newest first [%s %s]", ids(hostItems), second.ID, first.ID)
	}
	got := hostItems[0]
	if got.ObligationID != feeOnly.ID || got.ParticipationID != feeOnly.ParticipationID || got.MatchID != feeOnlyMatch || got.PayerID != secondPlayer || got.Purpose != "MATCH_PAYMENT" || got.ObligationAmountMinor != 50_000 || got.Currency != "VND" || got.AmountMinor != 50_000 || got.Reference != "FT-P2" || got.Status != "SUBMITTED" {
		t.Fatalf("host item=%+v", got)
	}
	if items := list(PayeeTransferReportFilter{ActorID: player}); len(items) != 0 {
		t.Fatalf("payer saw incoming reports %v", ids(items))
	}
	if items := list(PayeeTransferReportFilter{ActorID: unrelatedHost}); !same(items, third.ID) {
		t.Fatalf("unrelated host list=%v, want only its own report %s", ids(items), third.ID)
	}
	if items := list(PayeeTransferReportFilter{ActorID: host, MatchID: depositMatch}); !same(items, first.ID) {
		t.Fatalf("match filter=%v, want [%s]", ids(items), first.ID)
	}
	if items := list(PayeeTransferReportFilter{ActorID: host, MatchID: otherMatch}); len(items) != 0 {
		t.Fatalf("another Host's match leaked %v", ids(items))
	}
	if items := list(PayeeTransferReportFilter{ActorID: host, Limit: 1}); !same(items, second.ID) {
		t.Fatalf("limit=1 list=%v", ids(items))
	}

	if _, err = service.Acknowledge(ctx, AcknowledgeRequest{ActorID: host, ReportID: first.ID, IdempotencyKey: "payee-ack", AmountReceivedMinor: 30_000}); err != nil {
		t.Fatal(err)
	}
	if _, err = service.MarkNotFound(ctx, host, second.ID, "payee-nf", "Không thấy giao dịch"); err != nil {
		t.Fatal(err)
	}
	if items := list(PayeeTransferReportFilter{ActorID: host}); len(items) != 0 {
		t.Fatalf("resolved reports stayed in the default (SUBMITTED) list: %v", ids(items))
	}
	if items := list(PayeeTransferReportFilter{ActorID: host, Status: "ACKNOWLEDGED"}); !same(items, first.ID) || items[0].Status != "ACKNOWLEDGED" {
		t.Fatalf("acknowledged list=%+v", items)
	}
	if items := list(PayeeTransferReportFilter{ActorID: host, Status: "NOT_FOUND"}); !same(items, second.ID) || items[0].ResolutionReason != "Không thấy giao dịch" {
		t.Fatalf("not-found list=%+v", items)
	}

	for _, bad := range []PayeeTransferReportFilter{
		{ActorID: host, Status: "PAID"},
		{ActorID: host, Status: "submitted"},
		{ActorID: host, MatchID: "not-a-uuid"},
		{ActorID: host, Limit: -1},
		{ActorID: host, Limit: 101},
		{},
	} {
		if _, err = service.PayeeTransferReports(ctx, bad); !errors.Is(err, ErrInvalid) {
			t.Errorf("filter=%+v error=%v, want ErrInvalid", bad, err)
		}
	}
}

func TestCancellationRefundRequiresPlayerConfirmation(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	service, _ := integrationService(t, now)
	event := PaymentRequiredEvent{EventID: "pay-event-cancel", ParticipationID: "70000000-0000-4000-8000-000000000001", MatchID: "71000000-0000-4000-8000-000000000001", PayerID: "72000000-0000-4000-8000-000000000001", PayeeID: "73000000-0000-4000-8000-000000000001", FeeMinor: 30_000, DepositMinor: 30_000, Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản", PolicyVersion: "MVP-2026-10-D15", InstructionVersion: 1, HoldExpiresAt: now.Add(30 * time.Minute), MatchStartAt: now.Add(8 * time.Hour), OccurredAt: now}
	deliverPaymentRequired(t, service, event)
	obligations, _ := service.Obligations(context.Background(), event.PayerID, event.ParticipationID)
	report, err := service.ReportTransfer(context.Background(), ReportTransferRequest{ActorID: event.PayerID, ObligationID: obligations[0].ID, IdempotencyKey: "cancel-report", AmountMinor: 30_000, ClaimedAt: now, Reference: "CANCEL"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.Acknowledge(context.Background(), AcknowledgeRequest{ActorID: event.PayeeID, ReportID: report.ID, IdempotencyKey: "cancel-ack", AmountReceivedMinor: 30_000}); err != nil {
		t.Fatal(err)
	}
	cancelEvent := CancellationEvent{EventID: "cancel-event-1", MatchID: event.MatchID, ParticipationID: event.ParticipationID, PlayerID: event.PayerID, HostID: event.PayeeID, Cause: "HOST_MATCH_CANCELLATION", Reason: "Mưa lớn", RefundOutcome: "FULL", PolicyVersion: "MVP-2026-10-D15", OccurredAt: now.Add(time.Hour)}
	payload, _ := json.Marshal(cancelEvent)
	handler := service.CancellationHandler()
	if err = handler(context.Background(), outbox.Message{Payload: payload}); err != nil {
		t.Fatal(err)
	}
	if err = handler(context.Background(), outbox.Message{Payload: payload}); err != nil {
		t.Fatal(err)
	}
	refunds, err := service.Refunds(context.Background(), event.PayerID)
	if err != nil || len(refunds) != 1 || refunds[0].AmountMinor != 30_000 || refunds[0].PolicyVersion != "MVP-2026-10-D15" {
		t.Fatalf("refunds=%+v error=%v", refunds, err)
	}
	refund, err := service.ReportRefundSent(context.Background(), ReportRefundRequest{ActorID: event.PayeeID, RefundID: refunds[0].ID, IdempotencyKey: "refund-sent", AmountMinor: 30_000, SentAt: now, Reference: "RF-1"})
	if err != nil || refund.Status != "REPORTED_SENT" {
		t.Fatalf("refund=%+v error=%v", refund, err)
	}
	if refund.Status == "CONFIRMED" {
		t.Fatal("host report incorrectly confirmed refund")
	}
	refund, err = service.ResolveRefund(context.Background(), event.PayerID, refund.ID, "refund-confirm", "CONFIRM", "")
	if err != nil || refund.Status != "CONFIRMED" {
		t.Fatalf("confirmed=%+v error=%v", refund, err)
	}
}

// A PAYMENT moderation case names a record id without saying which table it is
// in; the preview must find obligations, transfer reports and refunds alike and
// say which one it found.
func TestPaymentSubjectIdentifiesEachRecordKind(t *testing.T) {
	ctx := context.Background()
	now := time.Now().UTC().Truncate(time.Second)
	service, settlement := integrationService(t, now)
	settlement.joined = false
	event := PaymentRequiredEvent{EventID: "pay-event-subject", ParticipationID: "64000000-0000-4000-8000-000000000001", MatchID: "65000000-0000-4000-8000-000000000001", PayerID: "66000000-0000-4000-8000-000000000001", PayeeID: "67000000-0000-4000-8000-000000000001", FeeMinor: 30_000, DepositMinor: 30_000, Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản", PolicyVersion: "MVP-2026-10-D15", InstructionVersion: 1, HoldExpiresAt: now.Add(30 * time.Minute), MatchStartAt: now.Add(time.Hour), OccurredAt: now}
	deliverPaymentRequired(t, service, event)
	obligations, err := service.Obligations(ctx, event.PayerID, event.ParticipationID)
	if err != nil || len(obligations) == 0 {
		t.Fatalf("obligations=%+v err=%v", obligations, err)
	}
	report, err := service.ReportTransfer(ctx, ReportTransferRequest{ActorID: event.PayerID, ObligationID: obligations[0].ID, IdempotencyKey: "subject-report", AmountMinor: 25_000, ClaimedAt: now, Reference: "SUBJ"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.Acknowledge(ctx, AcknowledgeRequest{ActorID: event.PayeeID, ReportID: report.ID, IdempotencyKey: "subject-ack", AmountReceivedMinor: 25_000}); err != nil {
		t.Fatal(err)
	}
	payload, _ := json.Marshal(map[string]any{"eventId": "deposit-satisfied:" + obligations[0].ID, "participationId": event.ParticipationID, "hostId": event.PayeeID, "occurredAt": now.Add(31 * time.Minute)})
	if err = service.DepositSatisfiedHandler()(ctx, outbox.Message{Payload: payload}); err != nil {
		t.Fatal(err)
	}
	refunds, err := service.Refunds(ctx, event.PayerID)
	if err != nil || len(refunds) != 1 {
		t.Fatalf("refunds=%+v err=%v", refunds, err)
	}
	for id, want := range map[string]PaymentSummary{
		obligations[0].ID: {Record: RecordObligation, AmountMinor: obligations[0].AmountMinor, Currency: "VND", MatchID: event.MatchID},
		report.ID:         {Record: RecordTransferReport, AmountMinor: 25_000, Currency: "VND", Status: "ACKNOWLEDGED", MatchID: event.MatchID},
		refunds[0].ID:     {Record: RecordRefund, AmountMinor: refunds[0].AmountMinor, Currency: "VND", Status: refunds[0].Status, MatchID: event.MatchID},
	} {
		got, err := service.PaymentSubject(ctx, id)
		if err != nil || got.Record != want.Record || got.AmountMinor != want.AmountMinor || got.Currency != want.Currency || got.MatchID != want.MatchID || got.Status == "" || (want.Status != "" && got.Status != want.Status) {
			t.Errorf("%s: got %+v err=%v, want %+v", want.Record, got, err, want)
		}
	}
	if _, err = service.PaymentSubject(ctx, "68000000-0000-4000-8000-000000000001"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown id err=%v, want ErrNotFound", err)
	}
}
