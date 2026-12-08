package payments

import (
	"context"
)

// PayeeTransferReport is a transfer report seen by the Host who is owed the
// money, with the obligation facts needed to act on it.
type PayeeTransferReport struct {
	TransferReport
	ParticipationID, MatchID, PayerID, Purpose, Currency string
	ObligationAmountMinor                                int64
}

// PayeeTransferReportFilter selects the caller's incoming reports. Status
// defaults to SUBMITTED, Limit to 50 (at most 100), and MatchID is optional.
type PayeeTransferReportFilter struct {
	ActorID, Status, MatchID string
	Limit                    int
}

const (
	defaultPayeeReportLimit = 50
	maxPayeeReportLimit     = 100
)

var transferReportStatuses = map[string]bool{"SUBMITTED": true, "ACKNOWLEDGED": true, "NOT_FOUND": true, "DISPUTED": true}

// PayeeTransferReports lists transfer reports on obligations the caller is
// owed, newest first.
func (s *Service) PayeeTransferReports(ctx context.Context, filter PayeeTransferReportFilter) ([]PayeeTransferReport, error) {
	if filter.Status == "" {
		filter.Status = "SUBMITTED"
	}
	if filter.Limit == 0 {
		filter.Limit = defaultPayeeReportLimit
	}
	if filter.ActorID == "" || !transferReportStatuses[filter.Status] || filter.Limit < 1 || filter.Limit > maxPayeeReportLimit || (filter.MatchID != "" && !validUUID(filter.MatchID)) {
		return nil, ErrInvalid
	}
	var matchID *string
	if filter.MatchID != "" {
		matchID = &filter.MatchID
	}
	rows, err := s.pool.Query(ctx, `SELECT r.id,r.obligation_id,r.reporter_id,r.amount_minor,r.claimed_at,r.reference,r.evidence_ref,r.status,r.resolution_reason,r.created_at,r.updated_at,o.participation_id,o.match_id,o.payer_id,o.purpose,o.amount_minor,o.currency FROM payments.transfer_reports r JOIN payments.obligations o ON o.id=r.obligation_id WHERE o.payee_id=$1 AND r.status=$2 AND ($3::uuid IS NULL OR o.match_id=$3::uuid) ORDER BY r.created_at DESC,r.id DESC LIMIT $4`, filter.ActorID, filter.Status, matchID, filter.Limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]PayeeTransferReport, 0)
	for rows.Next() {
		var item PayeeTransferReport
		if err = rows.Scan(&item.ID, &item.ObligationID, &item.ReporterID, &item.AmountMinor, &item.ClaimedAt, &item.Reference, &item.EvidenceRef, &item.Status, &item.ResolutionReason, &item.CreatedAt, &item.UpdatedAt, &item.ParticipationID, &item.MatchID, &item.PayerID, &item.Purpose, &item.ObligationAmountMinor, &item.Currency); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// validUUID reports whether v is a canonical 8-4-4-4-12 hexadecimal UUID.
func validUUID(v string) bool {
	if len(v) != 36 {
		return false
	}
	for i, r := range v {
		switch {
		case i == 8 || i == 13 || i == 18 || i == 23:
			if r != '-' {
				return false
			}
		case !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F'):
			return false
		}
	}
	return true
}
