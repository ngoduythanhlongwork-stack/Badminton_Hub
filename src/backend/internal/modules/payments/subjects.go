package payments

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// Kinds of payment record a PAYMENT moderation case can point at.
const (
	RecordObligation     = "OBLIGATION"
	RecordTransferReport = "TRANSFER_REPORT"
	RecordRefund         = "REFUND"
)

// PaymentSummary identifies the payment record a moderation case points at.
// A PAYMENT case's subjectId is not tied to one table, so the id is looked up
// as an obligation, a transfer report and a refund (ids are UUIDs, so at most
// one matches) and Record says which it was.
type PaymentSummary struct {
	Record, Currency, Status, MatchID string
	AmountMinor                       int64
}

// PaymentSubject returns ErrNotFound when the id is none of the three records.
func (s *Service) PaymentSubject(ctx context.Context, subjectID string) (PaymentSummary, error) {
	var p PaymentSummary
	err := s.pool.QueryRow(ctx, `SELECT 'OBLIGATION',amount_minor,currency,status,match_id::text FROM payments.obligations WHERE id=$1
UNION ALL SELECT 'TRANSFER_REPORT',t.amount_minor,o.currency,t.status,o.match_id::text FROM payments.transfer_reports t JOIN payments.obligations o ON o.id=t.obligation_id WHERE t.id=$1
UNION ALL SELECT 'REFUND',amount_minor,currency,status,match_id::text FROM payments.refunds WHERE id=$1
LIMIT 1`, subjectID).Scan(&p.Record, &p.AmountMinor, &p.Currency, &p.Status, &p.MatchID)
	if errors.Is(err, pgx.ErrNoRows) {
		return PaymentSummary{}, ErrNotFound
	}
	if err != nil {
		return PaymentSummary{}, fmt.Errorf("reading payment subject: %w", err)
	}
	return p, nil
}
