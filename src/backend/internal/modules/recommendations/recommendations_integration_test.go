//go:build integration

package recommendations

import (
	"context"
	"testing"
	"time"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

type fakeProfiles struct{}

func (fakeProfiles) RecommendationProfile(context.Context, string) (Profile, error) {
	return Profile{SkillLevel: 3, Area: "Q1"}, nil
}

func (fakeProfiles) HostReliabilities(context.Context, []string) (map[string]string, error) {
	return map[string]string{}, nil
}

type fakeCandidates struct{ items []Candidate }

func (f fakeCandidates) RecommendationCandidates(context.Context, string, int) ([]Candidate, error) {
	return f.items, nil
}

func TestRecommendChecksBlocksOnce(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	start := time.Now().UTC().Add(24 * time.Hour)
	candidate := func(id, host string) Candidate {
		return Candidate{ID: id, HostID: host, Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh", Format: "DOUBLES", Style: "SOCIAL", StartAt: start, EndAt: start.Add(time.Hour), MinLevel: 1, MaxLevel: 6}
	}
	candidates := fakeCandidates{items: []Candidate{
		candidate("d1000000-0000-4000-8000-000000000001", "host-a"),
		candidate("d1000000-0000-4000-8000-000000000002", "host-b"),
		candidate("d1000000-0000-4000-8000-000000000003", "host-a"),
	}}
	policy := &countingPolicy{blocked: map[string]bool{"host-b": true}}
	service, err := NewService(pool, fakeProfiles{}, candidates, policy, nil)
	if err != nil {
		t.Fatal(err)
	}
	result, err := service.Recommend(ctx, "d2000000-0000-4000-8000-000000000001")
	if err != nil {
		t.Fatal(err)
	}
	if policy.calls != 1 {
		t.Fatalf("policy calls = %d, want 1", policy.calls)
	}
	got := map[string]bool{}
	for _, item := range result.Items {
		got[item.MatchID] = true
	}
	if len(result.Items) != 2 || !got["d1000000-0000-4000-8000-000000000001"] || !got["d1000000-0000-4000-8000-000000000003"] {
		t.Fatalf("items = %+v", result.Items)
	}
}

// D-24 keeps analytics events 13 months and recommendation exposures 90 days. The pass runs on every
// maintenance tick, so it must delete exactly the expired rows and keep everything younger.
func TestApplyRetentionDeletesOnlyExpiredRows(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 9, 3, 0, 0, 0, time.UTC)
	events := map[string]time.Time{
		"old-event":   now.AddDate(0, -13, -1),
		"young-event": now.AddDate(0, -12, 0),
	}
	for key, at := range events {
		if _, err = pool.Exec(ctx, `INSERT INTO recommendations.analytics_events(id,event_key,event_type,occurred_at,recorded_at) VALUES(gen_random_uuid(),$1,'SearchSubmitted',$2,$2)`, key, at); err != nil {
			t.Fatal(err)
		}
	}
	exposures := map[string]time.Time{
		"00000000-0000-4000-8000-000000000091": now.AddDate(0, 0, -91),
		"00000000-0000-4000-8000-000000000089": now.AddDate(0, 0, -89),
	}
	for id, at := range exposures {
		if _, err = pool.Exec(ctx, `INSERT INTO recommendations.exposures(id,player_id,scoring_version,candidate_count,result_match_ids,reason_codes,exposed_at) VALUES($1,gen_random_uuid(),$2,0,'{}','{}',$3)`, id, ScoringVersion, at); err != nil {
			t.Fatal(err)
		}
	}

	if err = NewMeasurement(pool, clock.Fixed{Time: now}).ApplyRetention(ctx); err != nil {
		t.Fatal(err)
	}

	var keys []string
	if err = pool.QueryRow(ctx, `SELECT coalesce(array_agg(event_key ORDER BY event_key),'{}') FROM recommendations.analytics_events WHERE event_key IN ('old-event','young-event')`).Scan(&keys); err != nil {
		t.Fatal(err)
	}
	if len(keys) != 1 || keys[0] != "young-event" {
		t.Fatalf("analytics events left = %v, want only young-event", keys)
	}
	var left []string
	if err = pool.QueryRow(ctx, `SELECT coalesce(array_agg(id::text ORDER BY id),'{}') FROM recommendations.exposures WHERE id = ANY($1::uuid[])`, []string{"00000000-0000-4000-8000-000000000091", "00000000-0000-4000-8000-000000000089"}).Scan(&left); err != nil {
		t.Fatal(err)
	}
	if len(left) != 1 || left[0] != "00000000-0000-4000-8000-000000000089" {
		t.Fatalf("exposures left = %v, want only the 89-day-old one", left)
	}
}
