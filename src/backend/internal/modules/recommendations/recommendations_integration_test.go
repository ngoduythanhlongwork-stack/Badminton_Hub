//go:build integration

package recommendations

import (
	"context"
	"testing"
	"time"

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
