//go:build integration

package communication

import (
	"context"
	"errors"
	"testing"
	"time"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

type openAccess struct{}

func (openAccess) RoomAccess(context.Context, string, string) (Access, error) {
	return Access{CanRead: true, CanSend: true}, nil
}

func TestRoomListReturnsNewestPage(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	base := time.Now().UTC().Truncate(time.Second)
	actor, match := "c3000000-0000-4000-8000-000000000001", "c3000000-0000-4000-8000-000000000002"
	for i, name := range []string{"m1", "m2", "m3", "m4", "m5"} {
		sender, err := NewService(pool, openAccess{}, clock.Fixed{Time: base.Add(time.Duration(i) * time.Minute)})
		if err != nil {
			t.Fatal(err)
		}
		if _, err = sender.Send(ctx, actor, match, "key-"+name, name); err != nil {
			t.Fatal(err)
		}
	}
	service, err := NewService(pool, openAccess{}, clock.Fixed{Time: base.Add(time.Hour)})
	if err != nil {
		t.Fatal(err)
	}
	expect := func(page Page, want ...string) {
		t.Helper()
		got := []string{}
		for _, m := range page.Messages {
			got = append(got, m.Body)
		}
		if len(got) != len(want) {
			t.Fatalf("got %v want %v", got, want)
		}
		for i := range got {
			if got[i] != want[i] {
				t.Fatalf("got %v want %v", got, want)
			}
		}
	}
	first, err := service.List(ctx, actor, match, 2, "")
	if err != nil {
		t.Fatal(err)
	}
	expect(first, "m4", "m5")
	if first.NextCursor == "" {
		t.Fatal("first page has no cursor")
	}
	second, err := service.List(ctx, actor, match, 2, first.NextCursor)
	if err != nil {
		t.Fatal(err)
	}
	expect(second, "m2", "m3")
	if second.NextCursor == "" {
		t.Fatal("second page has no cursor")
	}
	last, err := service.List(ctx, actor, match, 2, second.NextCursor)
	if err != nil {
		t.Fatal(err)
	}
	expect(last, "m1")
	if last.NextCursor != "" {
		t.Fatalf("last page cursor=%q", last.NextCursor)
	}
	if _, err = service.List(ctx, actor, match, 2, "garbage"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("garbage cursor err=%v", err)
	}
}
