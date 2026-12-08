package matches

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// PlayHistory is Matches' read contract for play badges (D-26): the facts
// about one account's past play, without any badge rule.
type PlayHistory struct {
	// Attended lists matches that have ended and that the account was present
	// at (CHECKED_IN or COMPLETED), ordered by end time.
	Attended []AttendedMatch
	// HostedCompleted lists matches the account hosted that reached COMPLETED,
	// ordered by end time.
	HostedCompleted []HostedMatch
}

// AttendedMatch carries the other accounts that were also present.
type AttendedMatch struct {
	MatchID     string
	EndedAt     time.Time
	CoPlayerIDs []string
}

type HostedMatch struct {
	MatchID string
	EndedAt time.Time
}

// PlayHistoryRepository reads PlayHistory as of now.
type PlayHistoryRepository interface {
	PlayHistory(ctx context.Context, accountID string, now time.Time) (PlayHistory, error)
}

// PlayHistory returns the account's play facts. Attendance corrected through
// a case (D-18) is read as it stands now.
func (s Service) PlayHistory(ctx context.Context, accountID string) (PlayHistory, error) {
	repo, ok := s.repo.(PlayHistoryRepository)
	if !ok {
		return PlayHistory{}, errors.New("matches repository does not support play history")
	}
	return repo.PlayHistory(ctx, accountID, s.now().UTC())
}

// A participation is "present" only when the host or a case confirmed it;
// NO_SHOW, UNKNOWN, cancelled and every pre-match state are not. A match must
// have ended and not been cancelled.
const attendedMatchesQuery = `WITH mine AS (
 SELECT DISTINCT m.id, m.end_at FROM matches.participations p JOIN matches.matches m ON m.id=p.match_id
 WHERE p.player_id=$1 AND p.status IN('CHECKED_IN','COMPLETED') AND m.status<>'CANCELLED' AND m.end_at<=$2
)
SELECT mine.id::text, mine.end_at,
 COALESCE(array_agg(DISTINCT o.player_id::text) FILTER (WHERE o.player_id IS NOT NULL), '{}')
FROM mine LEFT JOIN matches.participations o
 ON o.match_id=mine.id AND o.player_id<>$1 AND o.status IN('CHECKED_IN','COMPLETED')
GROUP BY mine.id, mine.end_at ORDER BY mine.end_at, mine.id`

const hostedCompletedQuery = `SELECT id::text, end_at FROM matches.matches
WHERE host_id=$1 AND status='COMPLETED' ORDER BY end_at, id`

func (r *PostgresRepository) PlayHistory(ctx context.Context, accountID string, now time.Time) (PlayHistory, error) {
	history := PlayHistory{Attended: []AttendedMatch{}, HostedCompleted: []HostedMatch{}}
	rows, err := r.pool.Query(ctx, attendedMatchesQuery, accountID, now)
	if err != nil {
		return PlayHistory{}, fmt.Errorf("reading attended matches: %w", err)
	}
	for rows.Next() {
		var match AttendedMatch
		if err = rows.Scan(&match.MatchID, &match.EndedAt, &match.CoPlayerIDs); err != nil {
			rows.Close()
			return PlayHistory{}, fmt.Errorf("scanning attended match: %w", err)
		}
		history.Attended = append(history.Attended, match)
	}
	rows.Close()
	if err = rows.Err(); err != nil {
		return PlayHistory{}, fmt.Errorf("reading attended matches: %w", err)
	}
	rows, err = r.pool.Query(ctx, hostedCompletedQuery, accountID)
	if err != nil {
		return PlayHistory{}, fmt.Errorf("reading hosted matches: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var match HostedMatch
		if err = rows.Scan(&match.MatchID, &match.EndedAt); err != nil {
			return PlayHistory{}, fmt.Errorf("scanning hosted match: %w", err)
		}
		history.HostedCompleted = append(history.HostedCompleted, match)
	}
	if err = rows.Err(); err != nil {
		return PlayHistory{}, fmt.Errorf("reading hosted matches: %w", err)
	}
	return history, nil
}
