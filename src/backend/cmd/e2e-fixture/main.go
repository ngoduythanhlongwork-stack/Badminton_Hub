// Command e2e-fixture prepares state that end-to-end tests cannot reach through
// the API in real time. It is test support only and refuses to run unless
// E2E_FIXTURES=1.
//
//	go run ./cmd/e2e-fixture complete-match <matchID>
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
	"time"

	"badmintonhub/internal/modules/matches"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const usage = "usage: go run ./cmd/e2e-fixture complete-match <matchID>"

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	if err := run(context.Background(), os.Args[1:], os.Stdout, logger); err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "e2e fixture failed:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string, stdout io.Writer, logger *slog.Logger) error {
	if os.Getenv("E2E_FIXTURES") != "1" {
		return errors.New("refusing to run: set E2E_FIXTURES=1, and only against a disposable test database")
	}
	if len(args) != 2 || args[0] != "complete-match" || strings.TrimSpace(args[1]) == "" {
		return errors.New(usage)
	}
	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if databaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return fmt.Errorf("initialize PostgreSQL: %w", err)
	}
	defer pool.Close()
	matchID := strings.TrimSpace(args[1])
	status, err := completeMatch(ctx, pool, matchID, time.Now().UTC().Truncate(time.Microsecond), logger)
	if err != nil {
		return err
	}
	return json.NewEncoder(stdout).Encode(map[string]string{"matchId": matchID, "status": string(status)})
}

// completeMatch moves the match into the past so that end_at = now-25h, then
// runs the real completion pass, so statuses, attendance revisions and the
// outbox change exactly as the API's maintenance loop would change them.
func completeMatch(ctx context.Context, pool *pgxpool.Pool, matchID string, now time.Time, logger *slog.Logger) (matches.Status, error) {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return "", fmt.Errorf("beginning transaction: %w", err)
	}
	defer tx.Rollback(context.Background())
	var status matches.Status
	var endAt time.Time
	err = tx.QueryRow(ctx, `SELECT status,end_at FROM matches.matches WHERE id=$1 FOR UPDATE`, matchID).Scan(&status, &endAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", fmt.Errorf("match %s not found", matchID)
	}
	if err != nil {
		return "", fmt.Errorf("reading match: %w", err)
	}
	switch status {
	case matches.StatusDraft, matches.StatusCancelled:
		return "", fmt.Errorf("match %s is %s and cannot be completed", matchID, status)
	case matches.StatusCompleted:
		logger.Info("match already completed", "match_id", matchID)
		return status, nil
	}
	shift := now.Add(-25 * time.Hour).Sub(endAt).Microseconds()
	if _, err = tx.Exec(ctx, `UPDATE matches.matches SET start_at=start_at+$2::bigint*interval '1 microsecond',end_at=end_at+$2::bigint*interval '1 microsecond' WHERE id=$1`, matchID, shift); err != nil {
		return "", fmt.Errorf("moving match times: %w", err)
	}
	// Participations copy the match's start/end for schedule-conflict checks.
	if _, err = tx.Exec(ctx, `UPDATE matches.participations SET start_at=start_at+$2::bigint*interval '1 microsecond',end_at=end_at+$2::bigint*interval '1 microsecond' WHERE match_id=$1`, matchID, shift); err != nil {
		return "", fmt.Errorf("moving participation times: %w", err)
	}
	if err = tx.Commit(ctx); err != nil {
		return "", fmt.Errorf("committing time shift: %w", err)
	}
	logger.Info("match moved into the past", "match_id", matchID, "shift", time.Duration(shift)*time.Microsecond)
	// The pass locks due matches with SKIP LOCKED, so a pass running at the same time (the API's
	// maintenance loop, or another test's fixture) may hold this match and finish it a moment later.
	// Run it again until the match is completed, for a few seconds at most.
	repository := matches.NewPostgresRepository(pool)
	for attempt := 1; ; attempt++ {
		completed, err := repository.CompleteDueMatches(ctx, now, 500)
		if err != nil {
			return "", fmt.Errorf("completing due matches: %w", err)
		}
		logger.Info("completion pass finished", "completed", completed, "attempt", attempt)
		if err = pool.QueryRow(ctx, `SELECT status FROM matches.matches WHERE id=$1`, matchID).Scan(&status); err != nil {
			return "", fmt.Errorf("reading match status: %w", err)
		}
		if status == matches.StatusCompleted {
			return status, nil
		}
		if attempt == completionAttempts {
			return "", fmt.Errorf("match %s is still %s after %d completion passes", matchID, status, attempt)
		}
		select {
		case <-ctx.Done():
			return "", fmt.Errorf("waiting to complete match %s: %w", matchID, ctx.Err())
		case <-time.After(250 * time.Millisecond):
		}
	}
}

// completionAttempts bounds the retries above to about five seconds.
const completionAttempts = 20
