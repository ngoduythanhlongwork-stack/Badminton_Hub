// Command import-venues loads reviewed venue rows from a CSV file into the venue
// catalogue and publishes them. It works through the venue service as the account
// in IMPORT_ACCOUNT_ID, so the permission and publish rules of the admin console
// apply. Without -apply it only reports what it would do.
//
//	go run ./cmd/import-venues [-apply] <file.csv>
package main

import (
	"context"
	"encoding/csv"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strconv"
	"strings"
	"time"

	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/venues"
	"github.com/jackc/pgx/v5/pgxpool"
)

const usage = "usage: go run ./cmd/import-venues [-apply] <file.csv>"

// columns the file must have; any other column (notes, how exact the coordinates are) is for the reviewer.
var columns = []string{"load", "name", "area", "address", "time_zone", "latitude", "longitude", "opening_hours", "courts", "price_amount", "price_unit", "price_source_kind", "price_source_reference", "price_updated_at"}

const maxCourts = 100

func main() {
	if err := run(context.Background(), os.Args[1:], os.Stdout); err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "venue import failed:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string, stdout io.Writer) error {
	flags := flag.NewFlagSet("import-venues", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	apply := flags.Bool("apply", false, "write to the database; without it nothing is changed")
	if err := flags.Parse(args); err != nil || flags.NArg() != 1 {
		return errors.New(usage)
	}
	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	accountID := strings.TrimSpace(os.Getenv("IMPORT_ACCOUNT_ID"))
	secret := os.Getenv("IDENTITY_TOKEN_SECRET")
	if databaseURL == "" || accountID == "" || len(secret) < 32 {
		return errors.New("DATABASE_URL, IMPORT_ACCOUNT_ID, and IDENTITY_TOKEN_SECRET (32+ bytes) are required")
	}
	file, err := os.Open(flags.Arg(0))
	if err != nil {
		return fmt.Errorf("opening the venue file: %w", err)
	}
	defer file.Close()
	rows, err := readRows(file)
	if err != nil {
		return err
	}
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return fmt.Errorf("initialize PostgreSQL: %w", err)
	}
	defer pool.Close()
	identityService, err := identity.NewService(identity.Config{Pool: pool, TokenSecret: []byte(secret)})
	if err != nil {
		return err
	}
	authorization := venueAuthorization{identity: identityService}
	service, err := venues.NewService(venues.NewPostgresRepository(pool), authorization, nil)
	if err != nil {
		return err
	}
	return importRows(ctx, service, authorization, accountID, rows, *apply, stdout)
}

// venueAuthorization answers as the API does (cmd/api): the global venue
// permission gives every venue, anything else only assigned ones.
type venueAuthorization struct{ identity *identity.Service }

func (adapter venueAuthorization) VenueManagementScope(ctx context.Context, accountID string) (venues.ManagementScope, error) {
	allowed, err := adapter.identity.HasPermission(ctx, identity.PermissionQuery{AccountID: accountID, Permission: identity.PermissionVenueManage, ScopeType: "GLOBAL"})
	if err != nil {
		return "", err
	}
	if allowed {
		return venues.ScopeAllVenues, nil
	}
	return venues.ScopeAssignedVenues, nil
}

// row is one line of the file that the reviewer marked for loading.
type row struct {
	line  int
	draft venues.Draft
}

// readRows returns the rows marked "yes" in the load column. Every problem in
// those rows is reported at once, and any problem refuses the whole file, so a
// half-reviewed file is never half-loaded.
func readRows(input io.Reader) ([]row, error) {
	reader := csv.NewReader(input)
	reader.FieldsPerRecord = -1
	records, err := reader.ReadAll()
	if err != nil {
		return nil, fmt.Errorf("reading the venue file: %w", err)
	}
	if len(records) == 0 {
		return nil, errors.New("the venue file is empty")
	}
	index := map[string]int{}
	for position, name := range records[0] {
		// Spreadsheet programs put a byte-order mark before the first header.
		index[strings.TrimSpace(strings.TrimPrefix(name, "\ufeff"))] = position
	}
	for _, name := range columns {
		if _, ok := index[name]; !ok {
			return nil, fmt.Errorf("the venue file has no %q column", name)
		}
	}
	var rows []row
	var problems []string
	seen := map[string]int{}
	for number, record := range records[1:] {
		line := number + 2
		field := func(name string) string {
			if index[name] >= len(record) {
				return ""
			}
			return strings.TrimSpace(record[index[name]])
		}
		switch strings.ToLower(field("load")) {
		case "yes":
		case "", "no":
			continue
		default:
			problems = append(problems, fmt.Sprintf("line %d: load must be yes or no, got %q", line, field("load")))
			continue
		}
		draft, err := draftFrom(field)
		if err == nil {
			err = venues.CheckPublishable(draft)
		}
		if err != nil {
			problems = append(problems, fmt.Sprintf("line %d (%s): %v", line, field("name"), err))
			continue
		}
		if earlier, ok := seen[key(draft.Name, draft.Address)]; ok {
			problems = append(problems, fmt.Sprintf("line %d (%s): same name and address as line %d", line, draft.Name, earlier))
			continue
		}
		seen[key(draft.Name, draft.Address)] = line
		rows = append(rows, row{line: line, draft: draft})
	}
	if len(problems) > 0 {
		return nil, fmt.Errorf("the venue file was refused, nothing was loaded:\n  %s", strings.Join(problems, "\n  "))
	}
	return rows, nil
}

func draftFrom(field func(string) string) (venues.Draft, error) {
	draft := venues.Draft{Name: field("name"), Area: field("area"), Address: field("address"), TimeZone: field("time_zone")}
	if field("latitude") != "" || field("longitude") != "" {
		latitude, latErr := strconv.ParseFloat(field("latitude"), 64)
		longitude, lonErr := strconv.ParseFloat(field("longitude"), 64)
		if latErr != nil || lonErr != nil {
			return venues.Draft{}, errors.New("latitude and longitude must both be numbers")
		}
		draft.Latitude, draft.Longitude = &latitude, &longitude
	}
	for _, hours := range strings.Split(field("opening_hours"), ";") {
		if hours = strings.TrimSpace(hours); hours != "" {
			draft.OpeningHours = append(draft.OpeningHours, hours)
		}
	}
	if field("courts") != "" {
		count, err := strconv.Atoi(field("courts"))
		if err != nil || count < 0 || count > maxCourts {
			return venues.Draft{}, fmt.Errorf("courts must be a number from 0 to %d", maxCourts)
		}
		for number := 1; number <= count; number++ {
			draft.Courts = append(draft.Courts, fmt.Sprintf("Sân %d", number))
		}
	}
	if field("price_amount") != "" {
		amount, err := strconv.ParseInt(field("price_amount"), 10, 64)
		if err != nil {
			return venues.Draft{}, errors.New("price_amount must be a whole number of đồng")
		}
		// A date alone says which day the price was read; the venue's own clock decides when that day began.
		location, err := time.LoadLocation(draft.TimeZone)
		if err != nil || draft.TimeZone == "" {
			return venues.Draft{}, errors.New("a price needs the venue's time_zone to date it")
		}
		updatedAt, err := time.ParseInLocation(time.DateOnly, field("price_updated_at"), location)
		if err != nil {
			return venues.Draft{}, errors.New("price_updated_at must be a date like 2026-05-11")
		}
		draft.Price = &venues.PriceGuidance{AmountMinor: amount, Currency: "VND", Unit: field("price_unit"), Source: venues.Source{Kind: field("price_source_kind"), Reference: field("price_source_reference"), UpdatedAt: updatedAt.UTC()}}
	}
	return draft, nil
}

// key decides when two rows are the same venue: same name at the same address,
// whatever the letter case or spacing.
func key(name, address string) string {
	fold := func(text string) string { return strings.ToLower(strings.Join(strings.Fields(text), " ")) }
	return fold(name) + "\n" + fold(address)
}

type catalogue interface {
	ListManaged(ctx context.Context, userID string, status venues.Status, limit int, pageCursor string) (venues.Page, error)
	Create(ctx context.Context, userID string, draft venues.Draft) (venues.Venue, error)
	Publish(ctx context.Context, userID, venueID string) (venues.Venue, error)
}

// importRows creates and publishes each row that the catalogue does not hold
// yet, so running the same file twice adds nothing the second time.
func importRows(ctx context.Context, service catalogue, authorization venues.Authorization, accountID string, rows []row, apply bool, stdout io.Writer) error {
	scope, err := authorization.VenueManagementScope(ctx, accountID)
	if err != nil {
		return fmt.Errorf("checking the account's venue permission: %w", err)
	}
	if scope != venues.ScopeAllVenues {
		return errors.New("the account in IMPORT_ACCOUNT_ID may not create venues: it needs the global venue management permission")
	}
	existing := map[string]venues.Status{}
	for pageCursor := ""; ; {
		page, err := service.ListManaged(ctx, accountID, "", 100, pageCursor)
		if err != nil {
			return fmt.Errorf("listing the venues already in the catalogue: %w", err)
		}
		for _, venue := range page.Venues {
			existing[key(venue.Name, venue.Address)] = venue.Status
		}
		if pageCursor = page.NextCursor; pageCursor == "" {
			break
		}
	}
	created, kept := 0, 0
	for _, row := range rows {
		if status, ok := existing[key(row.draft.Name, row.draft.Address)]; ok {
			kept++
			_, _ = fmt.Fprintf(stdout, "kept     line %d: %s (already in the catalogue as %s)\n", row.line, row.draft.Name, status)
			continue
		}
		created++
		if !apply {
			_, _ = fmt.Fprintf(stdout, "would add line %d: %s\n", row.line, row.draft.Name)
			continue
		}
		venue, err := service.Create(ctx, accountID, row.draft)
		if err != nil {
			return fmt.Errorf("line %d (%s): creating the venue: %w", row.line, row.draft.Name, err)
		}
		if _, err = service.Publish(ctx, accountID, venue.ID); err != nil {
			return fmt.Errorf("line %d (%s): the venue was created as a draft (%s) but not published: %w", row.line, row.draft.Name, venue.ID, err)
		}
		_, _ = fmt.Fprintf(stdout, "added    line %d: %s\n", row.line, row.draft.Name)
	}
	if apply {
		_, _ = fmt.Fprintf(stdout, "%d venues added and published, %d already there\n", created, kept)
	} else {
		_, _ = fmt.Fprintf(stdout, "dry run: %d venues would be added, %d are already there; run again with -apply to write\n", created, kept)
	}
	return nil
}
