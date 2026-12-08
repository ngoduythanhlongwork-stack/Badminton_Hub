//go:build integration

package matches

import (
	"context"
	"fmt"
	"slices"
	"testing"
	"time"
)

// Badges rest on these facts, so the query must only count confirmed
// presence at matches that really happened.
func TestPlayHistoryCountsOnlyConfirmedPresenceAtEndedMatches(t *testing.T) {
	ctx := context.Background()
	r := integrationRepo(t)
	now := time.Now().UTC().Truncate(time.Second)
	const (
		me    = "41000000-0000-4000-8000-000000000001"
		x     = "41000000-0000-4000-8000-000000000002"
		y     = "41000000-0000-4000-8000-000000000003"
		z     = "41000000-0000-4000-8000-000000000004"
		w     = "41000000-0000-4000-8000-000000000005"
		v     = "41000000-0000-4000-8000-000000000006"
		u     = "41000000-0000-4000-8000-000000000007"
		other = "31000000-0000-4000-8000-000000000001"
	)
	matchID := func(n int) string { return fmt.Sprintf("21000000-0000-4000-8000-%012d", n) }
	participation := 0
	seed := func(n int, host string, endedAgo time.Duration, status Status, present map[string]ParticipationStatus) string {
		t.Helper()
		id := matchID(n)
		// Created in the future so publishing is allowed, then moved into the past.
		start := now.Add(24 * time.Hour)
		seededOpen(t, r, id, host, start, start.Add(time.Hour), 8)
		end := now.Add(-endedAgo)
		if _, err := r.pool.Exec(ctx, `UPDATE matches.matches SET start_at=$2,end_at=$3,status=$4,completed_at=CASE WHEN $4='COMPLETED' THEN $3::timestamptz END WHERE id=$1`, id, end.Add(-time.Hour), end, status); err != nil {
			t.Fatal(err)
		}
		for player, state := range present {
			participation++
			if _, err := r.pool.Exec(ctx, `INSERT INTO matches.participations(id,match_id,player_id,status,start_at,end_at,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$7)`,
				fmt.Sprintf("51000000-0000-4000-8000-%012d", participation), id, player, state, end.Add(-time.Hour), end, now); err != nil {
				t.Fatal(err)
			}
		}
		return id
	}
	// A: completed. Only x was confirmed present alongside me.
	a := seed(1, other, 48*time.Hour, StatusCompleted, map[string]ParticipationStatus{me: ParticipationCompleted, x: ParticipationCompleted, y: ParticipationNoShow, z: ParticipationUnknown, w: ParticipationCancelled})
	// B: ended an hour ago, still inside the 24h completion window.
	b := seed(2, other, time.Hour, StatusInProgress, map[string]ParticipationStatus{me: ParticipationCheckedIn, x: ParticipationCheckedIn, v: ParticipationCheckedIn})
	// C: checked in but the match has not ended yet.
	seed(3, other, -time.Hour, StatusInProgress, map[string]ParticipationStatus{me: ParticipationCheckedIn, u: ParticipationCheckedIn})
	// D: I was a no-show.
	seed(4, other, 72*time.Hour, StatusCompleted, map[string]ParticipationStatus{me: ParticipationNoShow, u: ParticipationCompleted})
	// E: the match was cancelled.
	seed(5, other, 72*time.Hour, StatusCancelled, map[string]ParticipationStatus{me: ParticipationCheckedIn, u: ParticipationCheckedIn})
	// Hosted by me: only the completed one counts.
	h1 := seed(6, me, 96*time.Hour, StatusCompleted, nil)
	seed(7, me, 96*time.Hour, StatusCancelled, nil)
	seed(8, me, 2*time.Hour, StatusInProgress, nil)

	service := Service{repo: r, now: func() time.Time { return now }}
	history, err := service.PlayHistory(ctx, me)
	if err != nil {
		t.Fatal(err)
	}
	if len(history.Attended) != 2 || history.Attended[0].MatchID != a || history.Attended[1].MatchID != b {
		t.Fatalf("attended=%+v, want [A B] in end order", history.Attended)
	}
	if !history.Attended[0].EndedAt.Equal(now.Add(-48 * time.Hour)) {
		t.Fatalf("A ended at %v", history.Attended[0].EndedAt)
	}
	if got := history.Attended[0].CoPlayerIDs; !slices.Equal(got, []string{x}) {
		t.Fatalf("A co-players=%v, want only x (no self, no-show, unknown or cancelled)", got)
	}
	got := slices.Clone(history.Attended[1].CoPlayerIDs)
	slices.Sort(got)
	if !slices.Equal(got, []string{x, v}) && !slices.Equal(got, []string{v, x}) {
		t.Fatalf("B co-players=%v", history.Attended[1].CoPlayerIDs)
	}
	if len(history.HostedCompleted) != 1 || history.HostedCompleted[0].MatchID != h1 {
		t.Fatalf("hosted=%+v, want only the completed one", history.HostedCompleted)
	}

	empty, err := service.PlayHistory(ctx, "41000000-0000-4000-8000-000000000099")
	if err != nil || empty.Attended == nil || len(empty.Attended) != 0 || len(empty.HostedCompleted) != 0 {
		t.Fatalf("no play: %+v err=%v", empty, err)
	}
}
