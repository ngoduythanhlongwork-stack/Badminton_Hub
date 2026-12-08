package matches

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// SubjectRepository reads single records, in any status, for an admin
// reviewing a moderation case about them. Missing records are ErrNotFound.
type SubjectRepository interface {
	MatchByID(ctx context.Context, matchID string) (Match, error)
	ReviewByID(ctx context.Context, reviewID string) (Review, error)
}

// MatchByID returns a match in any status, drafts included.
func (r *PostgresRepository) MatchByID(ctx context.Context, matchID string) (Match, error) {
	return r.get(ctx, r.pool, matchID, false, false)
}

// ReviewByID returns one review.
func (r *PostgresRepository) ReviewByID(ctx context.Context, reviewID string) (Review, error) {
	review, err := r.reviewByID(ctx, r.pool, reviewID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Review{}, ErrNotFound
	}
	if err != nil {
		return Review{}, fmt.Errorf("reading review: %w", err)
	}
	return review, nil
}

// MatchSubject returns a match in any status for a moderation preview. The
// caller must already be authorized to review moderation cases.
func (s Service) MatchSubject(ctx context.Context, matchID string) (Match, error) {
	repo, ok := s.repo.(SubjectRepository)
	if !ok {
		return Match{}, ErrInvalid
	}
	return repo.MatchByID(ctx, matchID)
}

// ReviewSubject returns a review for a moderation preview.
func (s Service) ReviewSubject(ctx context.Context, reviewID string) (Review, error) {
	repo, ok := s.repo.(SubjectRepository)
	if !ok {
		return Review{}, ErrInvalid
	}
	return repo.ReviewByID(ctx, reviewID)
}

// ParticipationSubject returns a participation (an ATTENDANCE case's subject)
// for a moderation preview.
func (s Service) ParticipationSubject(ctx context.Context, participationID string) (Participation, error) {
	return s.repo.Participation(ctx, participationID)
}
