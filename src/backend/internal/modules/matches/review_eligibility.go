package matches

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// ReviewEligibility applies the same rules as SubmitReview (COMPLETED, seven-day
// window, attended reviewer and target) without writing anything.
func (r *PostgresRepository) ReviewEligibility(ctx context.Context, accountID, matchID string, now time.Time) (ReviewEligibility, error) {
	var status Status
	var completedAt *time.Time
	err := r.pool.QueryRow(ctx, `SELECT status,completed_at FROM matches.matches WHERE id=$1`, matchID).Scan(&status, &completedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return ReviewEligibility{}, ErrNotFound
	}
	if err != nil {
		return ReviewEligibility{}, err
	}
	var own ParticipationStatus
	err = r.pool.QueryRow(ctx, `SELECT status FROM matches.participations WHERE match_id=$1 AND player_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1`, matchID, accountID).Scan(&own)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return ReviewEligibility{}, err
	}
	attended := own == ParticipationCheckedIn || own == ParticipationCompleted
	result := decideReviewEligibility(matchID, status, completedAt, attended, now)
	if !attended {
		return result, nil
	}
	rows, err := r.pool.Query(ctx, `SELECT p.player_id::text,EXISTS(SELECT 1 FROM matches.reviews v WHERE v.match_id=p.match_id AND v.reviewer_id=$2 AND v.target_player_id=p.player_id)
FROM (SELECT DISTINCT ON (player_id) id,match_id,player_id,status,created_at FROM matches.participations WHERE match_id=$1 AND player_id<>$2 ORDER BY player_id,created_at DESC,id DESC) p
WHERE p.status IN('CHECKED_IN','COMPLETED') ORDER BY p.created_at,p.id`, matchID, accountID)
	if err != nil {
		return ReviewEligibility{}, err
	}
	defer rows.Close()
	for rows.Next() {
		var target ReviewTarget
		if err = rows.Scan(&target.PlayerID, &target.Reviewed); err != nil {
			return ReviewEligibility{}, err
		}
		result.Targets = append(result.Targets, target)
	}
	return result, rows.Err()
}

// decideReviewEligibility orders the reasons NOT_ATTENDED, NOT_COMPLETED,
// WINDOW_CLOSED. The window boundary matches SubmitReview: still open at exactly
// completedAt+7d.
func decideReviewEligibility(matchID string, status Status, completedAt *time.Time, attended bool, now time.Time) ReviewEligibility {
	result := ReviewEligibility{MatchID: matchID, Targets: []ReviewTarget{}}
	if completedAt != nil {
		closesAt := completedAt.UTC().Add(7 * 24 * time.Hour)
		result.ClosesAt = &closesAt
	}
	reason := ""
	switch {
	case !attended:
		reason = ReviewReasonNotAttended
	case status != StatusCompleted || result.ClosesAt == nil:
		reason = ReviewReasonNotCompleted
	case now.After(*result.ClosesAt):
		reason = ReviewReasonWindowClosed
	}
	if reason == "" {
		result.Reviewable = true
	} else {
		result.Reason = &reason
	}
	return result
}
