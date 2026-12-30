package matches

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

func contactDraft(contact string, now time.Time) Draft {
	return Draft{Title: "Kèo", Description: "Mô tả", Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", VenueID: "v", StartAt: now.Add(time.Hour), EndAt: now.Add(2 * time.Hour), MinLevel: 1, MaxLevel: 6, Capacity: 4, Currency: "VND", JoinMode: JoinApproval, CourtAttested: true, HostContact: contact}
}

// A match without a usable contact leaves the player with no way to settle the
// place, now that nothing in the product does it for them (MA-BR12).
func TestDraftNeedsAOneLineContact(t *testing.T) {
	now := time.Now().UTC()
	repository := &fakeRepo{}
	service, err := NewService(repository, fakeEligibility{allowed: true}, fakeEligibility{allowed: true, level: 2}, fakeVenue{}, func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	for name, contact := range map[string]string{"empty": "", "blank": "   ", "201 characters": strings.Repeat("ộ", 201), "two lines": "a\nb", "tab": "a\tb", "line separator": "a\u2028b"} {
		if _, err := service.Create(context.Background(), "host", contactDraft(contact, now)); !errors.Is(err, ErrInvalid) {
			t.Errorf("create with %s contact: error=%v", name, err)
		}
		if _, err := service.UpdateDraft(context.Background(), "host", "m", contactDraft(contact, now)); !errors.Is(err, ErrInvalid) {
			t.Errorf("update with %s contact: error=%v", name, err)
		}
	}
	for _, contact := range []string{"0901 234 567 (Zalo)", strings.Repeat("ộ", 200)} {
		if _, err := service.Create(context.Background(), "host", contactDraft("  "+contact+" ", now)); err != nil {
			t.Errorf("contact %q refused: %v", contact, err)
		}
		if repository.contact != contact {
			t.Errorf("stored contact=%q, want it trimmed to %q", repository.contact, contact)
		}
	}
}

// Drafts written before contacts existed have none; they must gain one before
// anyone can ask to join.
func TestPublishRefusesADraftWithoutContact(t *testing.T) {
	now := time.Now().UTC()
	repository := &fakeRepo{match: Match{HostID: "host", Title: "A", Description: "D", Format: "DOUBLES", Style: "SOCIAL", Rules: "R", Venue: VenueSnapshot{ID: "v", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: now.Add(time.Hour), EndAt: now.Add(2 * time.Hour), MinLevel: 1, MaxLevel: 6, Capacity: 2, Currency: "VND", JoinMode: JoinInstant, CourtAttested: true, Status: StatusDraft}}
	service, err := NewService(repository, fakeEligibility{allowed: true}, fakeEligibility{allowed: true, level: 2}, fakeVenue{}, func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.Publish(context.Background(), "host", "m"); !errors.Is(err, ErrInvalid) || repository.published {
		t.Fatalf("error=%v published=%v", err, repository.published)
	}
	repository.contact = "0901234567"
	if _, err = service.Publish(context.Background(), "host", "m"); err != nil || !repository.published {
		t.Fatalf("error=%v published=%v", err, repository.published)
	}
}
