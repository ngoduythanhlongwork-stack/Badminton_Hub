//go:build integration

package main

import (
	"bytes"
	"context"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/venues"
	"badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

// The import has to leave what a player will see: a published venue with the
// reviewed hours, courts and price guidance, and the same venue only once when
// the file is loaded again.
func TestImportPublishesReviewedVenuesOnceInPostgres(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool, identity.Migrations(), venues.Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	authorization := fakeScope(venues.ScopeAllVenues)
	service, err := venues.NewService(venues.NewPostgresRepository(pool), authorization, nil)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := readRows(strings.NewReader(header + kyHoa +
		"no,Sân chưa đủ,Quận 3,Phường 11,Asia/Ho_Chi_Minh,,,,,,,,,,,thiếu giờ mở cửa\n"))
	if err != nil {
		t.Fatal(err)
	}
	const admin = "00000000-0000-4000-8000-000000000001"
	for run := 1; run <= 2; run++ {
		var stdout bytes.Buffer
		if err = importRows(ctx, service, authorization, admin, rows, true, &stdout); err != nil {
			t.Fatalf("run %d: %v", run, err)
		}
		page, err := service.List(ctx, venues.Filters{Limit: 20})
		if err != nil {
			t.Fatal(err)
		}
		if len(page.Venues) != 1 {
			t.Fatalf("run %d: %d published venues, want 1; output:\n%s", run, len(page.Venues), stdout.String())
		}
		venue := page.Venues[0]
		if venue.Status != venues.StatusPublished || venue.Name != "Sân cầu lông Kỳ Hòa" || venue.Area != "Quận 10" || len(venue.OpeningHours) != 2 || len(venue.Courts) != 3 {
			t.Fatalf("run %d: venue=%+v", run, venue)
		}
		if venue.Price == nil || venue.Price.AmountMinor != 40000 || venue.Price.Unit != "HOUR" || venue.Price.Source.Kind != "LISTING" || venue.Price.Source.Reference != "https://example.org/list" || !venue.Price.Source.UpdatedAt.Equal(time.Date(2026, 5, 10, 17, 0, 0, 0, time.UTC)) {
			t.Fatalf("run %d: price=%+v", run, venue.Price)
		}
	}
	managed, err := service.ListManaged(ctx, admin, "", 100, "")
	if err != nil || len(managed.Venues) != 1 {
		t.Fatalf("managed=%+v err=%v", managed.Venues, err)
	}
}
