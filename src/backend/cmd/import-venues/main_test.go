package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"os"
	"strings"
	"testing"
	"time"

	"badmintonhub/internal/modules/venues"
)

const header = "load,name,area,address,time_zone,latitude,longitude,coordinate_precision,opening_hours,courts,price_amount,price_unit,price_source_kind,price_source_reference,price_updated_at,notes\n"

const kyHoa = "yes,Sân cầu lông Kỳ Hòa,Quận 10,\"238 Đường 3 Tháng 2, Hòa Hưng\",Asia/Ho_Chi_Minh,10.7717,106.6736,số nhà,05:00–12:00; 14:00–22:00,3,40000,HOUR,LISTING,https://example.org/list,2026-05-11,\n"

type fakeScope venues.ManagementScope

func (scope fakeScope) VenueManagementScope(context.Context, string) (venues.ManagementScope, error) {
	return venues.ManagementScope(scope), nil
}

// fakeCatalogue keeps what the import wrote, and serves it back one venue a page
// so that the import has to follow the cursor.
type fakeCatalogue struct {
	venues    []venues.Venue
	published []string
}

func (f *fakeCatalogue) ListManaged(_ context.Context, _ string, _ venues.Status, _ int, pageCursor string) (venues.Page, error) {
	position := 0
	for index, venue := range f.venues {
		if venue.ID == pageCursor {
			position = index + 1
		}
	}
	if position >= len(f.venues) {
		return venues.Page{}, nil
	}
	page := venues.Page{Venues: f.venues[position : position+1]}
	if position+1 < len(f.venues) {
		page.NextCursor = f.venues[position].ID
	}
	return page, nil
}

func (f *fakeCatalogue) Create(_ context.Context, _ string, draft venues.Draft) (venues.Venue, error) {
	venue := venues.Venue{ID: "v" + string(rune('1'+len(f.venues))), Name: draft.Name, Address: draft.Address, Status: venues.StatusDraft}
	f.venues = append(f.venues, venue)
	return venue, nil
}

func (f *fakeCatalogue) Publish(_ context.Context, _ string, venueID string) (venues.Venue, error) {
	f.published = append(f.published, venueID)
	return venues.Venue{ID: venueID, Status: venues.StatusPublished}, nil
}

// A reviewed row has to reach the catalogue as the reviewer saw it: both
// opening spans, the court count as courts a Host can pick, and the price with
// where and when it was read, dated on the venue's own calendar day.
func TestReadRowsBuildsThePublishableDraft(t *testing.T) {
	rows, err := readRows(strings.NewReader("\ufeff" + header + kyHoa))
	if err != nil || len(rows) != 1 {
		t.Fatalf("rows=%+v err=%v", rows, err)
	}
	draft := rows[0].draft
	if rows[0].line != 2 || draft.Name != "Sân cầu lông Kỳ Hòa" || draft.Area != "Quận 10" || draft.Address != "238 Đường 3 Tháng 2, Hòa Hưng" || draft.TimeZone != "Asia/Ho_Chi_Minh" {
		t.Fatalf("draft=%+v", draft)
	}
	if *draft.Latitude != 10.7717 || *draft.Longitude != 106.6736 {
		t.Fatalf("coordinates=%v,%v", *draft.Latitude, *draft.Longitude)
	}
	if strings.Join(draft.OpeningHours, "|") != "05:00–12:00|14:00–22:00" || strings.Join(draft.Courts, "|") != "Sân 1|Sân 2|Sân 3" {
		t.Fatalf("hours=%v courts=%v", draft.OpeningHours, draft.Courts)
	}
	want := venues.PriceGuidance{AmountMinor: 40000, Currency: "VND", Unit: "HOUR", Source: venues.Source{Kind: "LISTING", Reference: "https://example.org/list", UpdatedAt: time.Date(2026, 5, 10, 17, 0, 0, 0, time.UTC)}}
	if draft.Price == nil || *draft.Price != want {
		t.Fatalf("price=%+v, want %+v", draft.Price, want)
	}
}

// Rows the reviewer has not approved may be incomplete; they must not block the
// file, and must never be loaded.
func TestReadRowsLeavesOutRowsNotMarkedYes(t *testing.T) {
	rows, err := readRows(strings.NewReader(header + kyHoa +
		"no,Sân thiếu tọa độ,Quận 3,Phường 11,Asia/Ho_Chi_Minh,,,không tìm thấy,,,,,,,,thiếu giờ mở cửa\n" +
		",Sân chưa duyệt,Quận 5,1 Đường A,Asia/Ho_Chi_Minh,,,,,,,,,,,\n"))
	if err != nil || len(rows) != 1 || rows[0].draft.Name != "Sân cầu lông Kỳ Hòa" {
		t.Fatalf("rows=%+v err=%v", rows, err)
	}
}

// One bad approved row refuses the whole file and names every bad line, so a
// reviewer fixes the file once and the catalogue never holds half of it.
func TestReadRowsRefusesTheWholeFileAndNamesEachBadLine(t *testing.T) {
	file := header + kyHoa +
		"yes,Sân không tọa độ,Quận 3,1 Đường A,Asia/Ho_Chi_Minh,,,,05:00–22:00,,,,,,,\n" +
		"yes,Sân không giờ,Quận 3,2 Đường A,Asia/Ho_Chi_Minh,10.78,106.68,,,,,,,,,\n" +
		"yes,Sân giá thiếu nguồn,Quận 3,3 Đường A,Asia/Ho_Chi_Minh,10.78,106.68,,05:00–22:00,,50000,HOUR,,,2026-05-11,\n" +
		"yes,Sân giá sai ngày,Quận 3,4 Đường A,Asia/Ho_Chi_Minh,10.78,106.68,,05:00–22:00,,50000,HOUR,LISTING,,11.05.2026,\n" +
		"maybe,Sân lưỡng lự,Quận 3,5 Đường A,Asia/Ho_Chi_Minh,10.78,106.68,,05:00–22:00,,,,,,,\n" +
		"yes,sân cầu lông  KỲ HÒA,Quận 10,\"238 đường 3 tháng 2,  Hòa Hưng\",Asia/Ho_Chi_Minh,10.7717,106.6736,,05:00–22:00,,,,,,,\n"
	rows, err := readRows(strings.NewReader(file))
	if err == nil || rows != nil {
		t.Fatalf("rows=%+v err=%v", rows, err)
	}
	for _, want := range []string{"nothing was loaded", "line 3 (Sân không tọa độ)", "line 4 (Sân không giờ)", "line 5 (Sân giá thiếu nguồn)", "line 6 (Sân giá sai ngày)", "line 7: load must be yes or no", "same name and address as line 2"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error does not mention %q:\n%v", want, err)
		}
	}
}

func TestReadRowsNeedsEveryColumn(t *testing.T) {
	_, err := readRows(strings.NewReader("load,name,area\nyes,Sân A,Quận 1\n"))
	if err == nil || !strings.Contains(err.Error(), `no "address" column`) {
		t.Fatalf("err=%v", err)
	}
}

// The default run is a rehearsal: it reports and writes nothing.
func TestImportWithoutApplyWritesNothing(t *testing.T) {
	rows, err := readRows(strings.NewReader(header + kyHoa))
	if err != nil {
		t.Fatal(err)
	}
	catalogue := &fakeCatalogue{}
	var stdout bytes.Buffer
	if err = importRows(context.Background(), catalogue, fakeScope(venues.ScopeAllVenues), "admin", rows, false, &stdout); err != nil {
		t.Fatal(err)
	}
	if len(catalogue.venues) != 0 || len(catalogue.published) != 0 || !strings.Contains(stdout.String(), "dry run: 1 venues would be added") {
		t.Fatalf("venues=%+v published=%v stdout=%q", catalogue.venues, catalogue.published, stdout.String())
	}
}

// Loading the same reviewed file again must not duplicate venues (VE-01), also
// when the catalogue is longer than one page and the name differs only in case.
func TestImportAddsNewVenuesOnceAndPublishesThem(t *testing.T) {
	rows, err := readRows(strings.NewReader(header + kyHoa +
		"yes,Sân B,Quận 5,2 Đường B,Asia/Ho_Chi_Minh,10.75,106.66,,05:00–22:00,,,,,,,\n"))
	if err != nil {
		t.Fatal(err)
	}
	catalogue := &fakeCatalogue{venues: []venues.Venue{
		{ID: "a", Name: "Sân khác", Address: "9 Đường C", Status: venues.StatusPublished},
		{ID: "b", Name: "SÂN B", Address: "2 đường b", Status: venues.StatusHidden},
	}}
	var stdout bytes.Buffer
	if err = importRows(context.Background(), catalogue, fakeScope(venues.ScopeAllVenues), "admin", rows, true, &stdout); err != nil {
		t.Fatal(err)
	}
	if len(catalogue.venues) != 3 || catalogue.venues[2].Name != "Sân cầu lông Kỳ Hòa" || len(catalogue.published) != 1 || catalogue.published[0] != catalogue.venues[2].ID {
		t.Fatalf("venues=%+v published=%v", catalogue.venues, catalogue.published)
	}
	if !strings.Contains(stdout.String(), "already in the catalogue as HIDDEN") || !strings.Contains(stdout.String(), "1 venues added and published, 1 already there") {
		t.Fatalf("stdout=%q", stdout.String())
	}
	stdout.Reset()
	if err = importRows(context.Background(), catalogue, fakeScope(venues.ScopeAllVenues), "admin", rows, true, &stdout); err != nil {
		t.Fatal(err)
	}
	if len(catalogue.venues) != 3 || len(catalogue.published) != 1 || !strings.Contains(stdout.String(), "0 venues added and published, 2 already there") {
		t.Fatalf("second run: venues=%d published=%v stdout=%q", len(catalogue.venues), catalogue.published, stdout.String())
	}
}

// Creating venues is an Admin act (D-11); a manager of assigned venues, or an
// account with no venue permission, must be turned away before anything is read
// or written.
func TestImportRefusesAnAccountThatMayNotCreateVenues(t *testing.T) {
	rows, err := readRows(strings.NewReader(header + kyHoa))
	if err != nil {
		t.Fatal(err)
	}
	catalogue := &fakeCatalogue{}
	err = importRows(context.Background(), catalogue, fakeScope(venues.ScopeAssignedVenues), "manager", rows, true, io.Discard)
	if err == nil || !strings.Contains(err.Error(), "may not create venues") || len(catalogue.venues) != 0 {
		t.Fatalf("err=%v venues=%+v", err, catalogue.venues)
	}
}

type failingPublish struct{ fakeCatalogue }

func (f *failingPublish) Publish(context.Context, string, string) (venues.Venue, error) {
	return venues.Venue{}, errors.New("connection lost")
}

// A venue left as a draft by a failed publish must be named, not counted as loaded.
func TestImportNamesTheDraftWhenPublishingFails(t *testing.T) {
	rows, err := readRows(strings.NewReader(header + kyHoa))
	if err != nil {
		t.Fatal(err)
	}
	err = importRows(context.Background(), &failingPublish{}, fakeScope(venues.ScopeAllVenues), "admin", rows, true, io.Discard)
	if err == nil || !strings.Contains(err.Error(), "created as a draft (v1) but not published") {
		t.Fatalf("err=%v", err)
	}
}

func TestRunNeedsOneFileAndItsSettings(t *testing.T) {
	for _, args := range [][]string{nil, {"-apply"}, {"a.csv", "b.csv"}, {"-drop", "a.csv"}} {
		if err := run(context.Background(), args, io.Discard); err == nil || !strings.Contains(err.Error(), "usage:") {
			t.Fatalf("args=%v err=%v", args, err)
		}
	}
	t.Setenv("DATABASE_URL", "postgres://unused")
	t.Setenv("IMPORT_ACCOUNT_ID", "")
	t.Setenv("IDENTITY_TOKEN_SECRET", strings.Repeat("s", 32))
	if err := run(context.Background(), []string{"a.csv"}, io.Discard); err == nil || !strings.Contains(err.Error(), "IMPORT_ACCOUNT_ID") {
		t.Fatalf("err=%v", err)
	}
}

// The pilot list in the repository is what an operator loads (D-31). Every row
// marked yes must pass the publish rules, and must sit inside Ho Chi Minh City,
// which catches a swapped latitude and longitude before players see a venue in
// the sea.
func TestPilotVenueFileIsLoadable(t *testing.T) {
	file, err := os.Open("../../../../infra/data/hcm-pilot-venues.csv")
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	rows, err := readRows(file)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) == 0 {
		t.Fatal("no row is marked yes")
	}
	for _, row := range rows {
		draft := row.draft
		if draft.TimeZone != "Asia/Ho_Chi_Minh" || *draft.Latitude < 10.35 || *draft.Latitude > 11.2 || *draft.Longitude < 106.35 || *draft.Longitude > 107.05 {
			t.Errorf("line %d (%s): time zone %q at %v,%v is not in Ho Chi Minh City", row.line, draft.Name, draft.TimeZone, *draft.Latitude, *draft.Longitude)
		}
		if draft.Price != nil && (draft.Price.Source.Kind != "LISTING" || !strings.HasPrefix(draft.Price.Source.Reference, "https://")) {
			t.Errorf("line %d (%s): a price read from an article must say so and link to it, got %+v", row.line, draft.Name, draft.Price.Source)
		}
	}
}
