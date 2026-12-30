package matches

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fakeEligibility struct {
	level   int
	allowed bool
}

func (f fakeEligibility) CanPublishMatch(context.Context, string) (bool, error) {
	return f.allowed, nil
}
func (f fakeEligibility) PlayerEligibility(context.Context, string) (PlayerEligibility, error) {
	return PlayerEligibility{Eligible: f.allowed, Level: f.level}, nil
}

type fakeVenue struct{}

func (fakeVenue) PublishedVenue(context.Context, string, string) (VenueSnapshot, error) {
	return VenueSnapshot{ID: "v", Name: "A", TimeZone: "Asia/Ho_Chi_Minh"}, nil
}

type fakeRepo struct {
	match     Match
	joined    bool
	published bool
	contact   string
}

func (f *fakeRepo) Create(_ context.Context, m Match, contact string) (Match, error) {
	f.contact = contact
	return m, nil
}
func (f *fakeRepo) UpdateDraft(_ context.Context, m Match, contact *string) (Match, error) {
	if contact != nil {
		f.contact = *contact
	}
	return m, nil
}
func (f *fakeRepo) HostContact(context.Context, string, string, time.Time) (string, error) {
	return f.contact, nil
}
func (f *fakeRepo) OwnedDraft(context.Context, string, string) (Match, error) {
	return f.match, nil
}
func (f *fakeRepo) Publish(context.Context, string, string, time.Time) (Match, error) {
	f.published = true
	return Match{}, nil
}
func (f *fakeRepo) PublicList(context.Context, Filters) (Page, error) { return Page{}, nil }
func (f *fakeRepo) PublicDetail(context.Context, string, string) (Match, error) {
	return f.match, nil
}
func (f *fakeRepo) Participation(context.Context, string) (Participation, error) {
	return Participation{MatchID: "m", PlayerID: "p", Status: ParticipationRequested}, nil
}
func (f *fakeRepo) Join(context.Context, string, string, string, time.Time) (Participation, error) {
	f.joined = true
	return Participation{Status: ParticipationJoined}, nil
}
func (f *fakeRepo) Decide(context.Context, string, string, string, string, ParticipationStatus, string, time.Time) (Participation, error) {
	return Participation{}, nil
}
func TestInstantSkillMismatchDenied(t *testing.T) {
	r := &fakeRepo{match: Match{MinLevel: 3, MaxLevel: 4, JoinMode: JoinInstant}}
	s, e := NewService(r, fakeEligibility{allowed: true}, fakeEligibility{allowed: true, level: 2}, fakeVenue{}, nil)
	if e != nil {
		t.Fatal(e)
	}
	_, e = s.Join(context.Background(), "p", "m", "key")
	if !errors.Is(e, ErrForbidden) || r.joined {
		t.Fatalf("got %v joined=%v", e, r.joined)
	}
}
func TestApprovalSkillMismatchCanRequest(t *testing.T) {
	r := &fakeRepo{match: Match{MinLevel: 3, MaxLevel: 4, JoinMode: JoinApproval}}
	s, _ := NewService(r, fakeEligibility{allowed: true}, fakeEligibility{allowed: true, level: 2}, fakeVenue{}, nil)
	if _, e := s.Join(context.Background(), "p", "m", "key"); e != nil {
		t.Fatal(e)
	}
	if !r.joined {
		t.Fatal("join request not delegated")
	}
}
func TestValidationPaidVNDAndTimezone(t *testing.T) {
	now := time.Now().UTC()
	m := Match{Title: "A", Description: "D", Format: "DOUBLES", Style: "SOCIAL", Rules: "R", Venue: VenueSnapshot{ID: "v", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: now.Add(time.Hour), EndAt: now.Add(2 * time.Hour), MinLevel: 1, MaxLevel: 6, Capacity: 2, Currency: "VND", JoinMode: JoinInstant, CourtAttested: true}
	if e := validate(m, now); e != nil {
		t.Fatal(e)
	}
	m.FeeMinor = 100_000
	m.DepositMinor = 30_000
	m.PaymentRecipient = "Host kèo"
	m.PaymentInstructions = "Chuyển khoản theo mã lượt"
	m.PaymentInstructionVersion = 1
	if err := validate(m, now); err != nil {
		t.Fatalf("valid paid match rejected: %v", err)
	}
	m.DepositMinor = 100_001
	if !errors.Is(validate(m, now), ErrInvalid) {
		t.Fatal("deposit above fee accepted")
	}
}
func TestNewServiceFailsClosed(t *testing.T) {
	if _, e := NewService(nil, nil, nil, nil, nil); !errors.Is(e, ErrInvalid) {
		t.Fatal(e)
	}
}

func TestPublishRechecksDraftTimeAndVenue(t *testing.T) {
	now := time.Now().UTC()
	repository := &fakeRepo{match: Match{HostID: "host", Title: "A", Description: "D", Format: "DOUBLES", Style: "SOCIAL", Rules: "R", Venue: VenueSnapshot{ID: "v", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: now.Add(-time.Minute), EndAt: now.Add(time.Hour), MinLevel: 1, MaxLevel: 6, Capacity: 2, Currency: "VND", JoinMode: JoinInstant, CourtAttested: true, Status: StatusDraft}}
	service, err := NewService(repository, fakeEligibility{allowed: true}, fakeEligibility{allowed: true, level: 2}, fakeVenue{}, func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.Publish(context.Background(), "host", "match"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("error=%v", err)
	}
	if repository.published {
		t.Fatal("past draft was published")
	}
}

// The review form must only be offered while SubmitReview would accept it, and
// a non-attendee must learn nothing beyond "you did not attend" (no roster leak).
func TestDecideReviewEligibilityPrecedence(t *testing.T) {
	completedAt := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	closesAt := completedAt.Add(7 * 24 * time.Hour)
	cases := []struct {
		name        string
		status      Status
		completedAt *time.Time
		attended    bool
		now         time.Time
		reviewable  bool
		reason      string
		closesAt    *time.Time
	}{
		{"non-attendee of an open match", StatusOpen, nil, false, completedAt, false, ReviewReasonNotAttended, nil},
		{"non-attendee of a completed match keeps the window hidden behind NOT_ATTENDED", StatusCompleted, &completedAt, false, completedAt, false, ReviewReasonNotAttended, &closesAt},
		{"attendee before completion", StatusInProgress, nil, true, completedAt, false, ReviewReasonNotCompleted, nil},
		{"attendee right after completion", StatusCompleted, &completedAt, true, completedAt.Add(time.Minute), true, "", &closesAt},
		{"attendee at the exact deadline", StatusCompleted, &completedAt, true, closesAt, true, "", &closesAt},
		{"attendee after the deadline", StatusCompleted, &completedAt, true, closesAt.Add(time.Second), false, ReviewReasonWindowClosed, &closesAt},
	}
	for _, c := range cases {
		got := decideReviewEligibility("m", c.status, c.completedAt, c.attended, c.now)
		if got.MatchID != "m" || got.Reviewable != c.reviewable {
			t.Fatalf("%s: got %+v", c.name, got)
		}
		if (c.reason == "") != (got.Reason == nil) || (got.Reason != nil && *got.Reason != c.reason) {
			t.Fatalf("%s: reason=%v want %q", c.name, got.Reason, c.reason)
		}
		if (c.closesAt == nil) != (got.ClosesAt == nil) || (got.ClosesAt != nil && !got.ClosesAt.Equal(*c.closesAt)) {
			t.Fatalf("%s: closesAt=%v want %v", c.name, got.ClosesAt, c.closesAt)
		}
		if got.Targets == nil || len(got.Targets) != 0 {
			t.Fatalf("%s: targets must start as an empty, non-nil list: %#v", c.name, got.Targets)
		}
	}
}
