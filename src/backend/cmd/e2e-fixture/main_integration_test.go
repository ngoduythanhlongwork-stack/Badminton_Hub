//go:build integration

package main

import (
	"context"
	"io"
	"log/slog"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/venues"
	"badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

// Playwright relies on this command to reach the review window now, so it must
// run the real completion rules: attended players COMPLETED, the rest UNKNOWN,
// and the participations' copied schedule moved with the match.
func TestCompleteMatchRunsRealCompletion(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool, venues.Catalog(), matches.Catalog())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	repo := matches.NewPostgresRepository(pool)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	now := time.Now().UTC().Truncate(time.Microsecond)
	start := now.Add(time.Hour)
	hostID := "c2000000-0000-4000-8000-000000000001"
	matchID := "c1000000-0000-4000-8000-000000000001"
	draftID := "c1000000-0000-4000-8000-000000000002"
	attended, absent := "c3000000-0000-4000-8000-000000000001", "c3000000-0000-4000-8000-000000000002"
	base := matches.Match{HostID: hostID, Title: "Kèo", Description: "Mô tả", Venue: matches.VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: start, EndAt: start.Add(90 * time.Minute), Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: 4, Currency: "VND", PaymentInstructionVersion: 1, CancellationPolicyVersion: "MVP-2026-10-D15", JoinMode: matches.JoinInstant, CourtAttested: true, CourtAttestedAt: now, Status: matches.StatusDraft, CreatedAt: now, UpdatedAt: now}
	for _, id := range []string{matchID, draftID} {
		m := base
		m.ID = id
		if _, err = repo.Create(ctx, m, "0900 000 000"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err = repo.Publish(ctx, hostID, matchID, now); err != nil {
		t.Fatal(err)
	}
	parts := map[string]matches.Participation{}
	for _, player := range []string{attended, absent} {
		p, joinErr := repo.Join(ctx, player, matchID, "join-"+player, now)
		if joinErr != nil {
			t.Fatal(joinErr)
		}
		parts[player] = p
	}
	if _, err = repo.RecordAttendance(ctx, hostID, parts[attended].ID, "attend", matches.ParticipationCheckedIn, "", start); err != nil {
		t.Fatal(err)
	}

	if _, err = completeMatch(ctx, pool, draftID, now, logger); err == nil || !strings.Contains(err.Error(), "DRAFT") {
		t.Fatalf("draft err=%v", err)
	}
	status, err := completeMatch(ctx, pool, matchID, now, logger)
	if err != nil || status != matches.StatusCompleted {
		t.Fatalf("status=%s err=%v", status, err)
	}
	var startAt, endAt time.Time
	var completedAt *time.Time
	if err = pool.QueryRow(ctx, `SELECT start_at,end_at,completed_at FROM matches.matches WHERE id=$1`, matchID).Scan(&startAt, &endAt, &completedAt); err != nil {
		t.Fatal(err)
	}
	if !endAt.Equal(now.Add(-25*time.Hour)) || endAt.Sub(startAt) != 90*time.Minute || completedAt == nil || !completedAt.Equal(now) {
		t.Fatalf("start=%v end=%v completed=%v now=%v", startAt, endAt, completedAt, now)
	}
	rows, err := pool.Query(ctx, `SELECT player_id::text,status,start_at,end_at FROM matches.participations WHERE match_id=$1`, matchID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	want := map[string]matches.ParticipationStatus{attended: matches.ParticipationCompleted, absent: matches.ParticipationUnknown}
	seen := 0
	for rows.Next() {
		var player string
		var got matches.ParticipationStatus
		var pStart, pEnd time.Time
		if err = rows.Scan(&player, &got, &pStart, &pEnd); err != nil {
			t.Fatal(err)
		}
		if got != want[player] || !pStart.Equal(startAt) || !pEnd.Equal(endAt) {
			t.Fatalf("participation %s status=%s start=%v end=%v", player, got, pStart, pEnd)
		}
		seen++
	}
	if err = rows.Err(); err != nil || seen != 2 {
		t.Fatalf("seen=%d err=%v", seen, err)
	}
	var outbox int
	if err = pool.QueryRow(ctx, `SELECT count(*) FROM platform.outbox_messages WHERE topic='matches.completed'`).Scan(&outbox); err != nil {
		t.Fatal(err)
	}
	if outbox != 1 {
		t.Fatalf("matches.completed messages=%d", outbox)
	}
	if again, againErr := completeMatch(ctx, pool, matchID, now.Add(time.Minute), logger); againErr != nil || again != matches.StatusCompleted {
		t.Fatalf("re-run status=%s err=%v", again, againErr)
	}
}
