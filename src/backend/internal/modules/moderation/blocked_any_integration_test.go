//go:build integration

package moderation

import (
	"context"
	"testing"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

func TestBlockedAnyCoversBothDirectionsInOneCall(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	service, err := NewService(pool, clock.System{})
	if err != nil {
		t.Fatal(err)
	}
	actor, blockedByActor, blockedActor, unrelated := "c1000000-0000-4000-8000-000000000001", "c1000000-0000-4000-8000-000000000002", "c1000000-0000-4000-8000-000000000003", "c1000000-0000-4000-8000-000000000004"
	if err = service.Block(ctx, actor, blockedByActor); err != nil {
		t.Fatal(err)
	}
	if err = service.Block(ctx, blockedActor, actor); err != nil {
		t.Fatal(err)
	}
	got, err := service.BlockedAny(ctx, actor, []string{blockedByActor, blockedActor, unrelated})
	if err != nil {
		t.Fatal(err)
	}
	if !got[blockedByActor] || !got[blockedActor] || got[unrelated] || len(got) != 2 {
		t.Fatalf("blocked = %v", got)
	}
	if err = service.Unblock(ctx, actor, blockedByActor); err != nil {
		t.Fatal(err)
	}
	if got, err = service.BlockedAny(ctx, actor, []string{blockedByActor}); err != nil || got[blockedByActor] {
		t.Fatalf("inactive block still reported: %v %v", got, err)
	}
}
