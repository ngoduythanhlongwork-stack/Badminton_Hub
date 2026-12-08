package main

import (
	"context"
	"errors"
	"testing"
	"time"

	"badmintonhub/internal/httpapi"
	"badmintonhub/internal/modules/communication"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/payments"
	"badmintonhub/internal/modules/players"
)

type fakeSubjects struct{ err error }

func (f fakeSubjects) MessageSummary(_ context.Context, id string) (communication.MessageSummary, error) {
	return communication.MessageSummary{ID: id, MatchID: "m1", SenderID: "s1", Body: "hello", ModerationState: "HIDDEN"}, f.err
}
func (f fakeSubjects) MatchSubject(_ context.Context, id string) (matches.Match, error) {
	return matches.Match{ID: id, Title: "Kèo tối", HostID: "h1", Status: matches.StatusDraft, Venue: matches.VenueSnapshot{Name: "Sân A"}}, f.err
}
func (f fakeSubjects) ReviewSubject(_ context.Context, id string) (matches.Review, error) {
	return matches.Review{ID: id, MatchID: "m1", ReviewerID: "r1", TargetPlayerID: "t1", MatchQuality: 2, HostRating: 3, SkillFeedback: "AS_EXPECTED"}, f.err
}
func (f fakeSubjects) ParticipationSubject(_ context.Context, id string) (matches.Participation, error) {
	return matches.Participation{ID: id, MatchID: "m1", PlayerID: "p1", Status: matches.ParticipationNoShow}, f.err
}
func (f fakeSubjects) GetPublicProfile(_ context.Context, id string) (players.PublicProfile, error) {
	return players.PublicProfile{AccountID: id, DisplayName: "Lan"}, f.err
}
func (f fakeSubjects) PaymentSubject(context.Context, string) (payments.PaymentSummary, error) {
	return payments.PaymentSummary{Record: payments.RecordRefund, AmountMinor: 50000, Currency: "VND", Status: "DUE", MatchID: "m1"}, f.err
}

func subjectsWith(err error) caseSubjects {
	f := fakeSubjects{err: err}
	return caseSubjects{messages: f, matches: f, users: f, payments: f}
}

func TestCaseSubjectMapsEveryKind(t *testing.T) {
	resolver := subjectsWith(nil)
	cases := map[string]any{
		"MESSAGE":    httpapi.MessageSubject{Kind: "MESSAGE", Body: "hello", SenderID: "s1", MatchID: "m1", CreatedAt: time.Time{}, ModerationState: "HIDDEN"},
		"MATCH":      httpapi.MatchSubject{Kind: "MATCH", Title: "Kèo tối", HostID: "h1", Status: "DRAFT", VenueName: "Sân A"},
		"USER":       httpapi.UserSubject{Kind: "USER", DisplayName: "Lan"},
		"ATTENDANCE": httpapi.AttendanceSubject{Kind: "ATTENDANCE", MatchID: "m1", PlayerID: "p1", Status: "NO_SHOW"},
		"PAYMENT":    httpapi.PaymentSubject{Kind: "PAYMENT", Record: "REFUND", AmountMinor: 50000, Currency: "VND", Status: "DUE", MatchID: "m1"},
	}
	for kind, want := range cases {
		got, err := resolver.CaseSubject(context.Background(), kind, "id")
		if err != nil || got != want {
			t.Errorf("%s: got %#v err=%v, want %#v", kind, got, err, want)
		}
	}
	review, err := resolver.CaseSubject(context.Background(), "REVIEW", "id")
	if err != nil {
		t.Fatal(err)
	}
	if r, ok := review.(httpapi.ReviewSubject); !ok || r.Tags == nil || r.Kind != "REVIEW" || r.MatchQuality != 2 {
		t.Fatalf("review=%#v; tags must be [] not null", review)
	}
}

// A deleted or never-completed subject must not break the case review: the
// admin still needs the case and its audit trail.
func TestCaseSubjectMissingRecordIsNull(t *testing.T) {
	for kind, notFound := range map[string]error{"MESSAGE": communication.ErrNotFound, "MATCH": matches.ErrNotFound, "REVIEW": matches.ErrNotFound, "ATTENDANCE": matches.ErrNotFound, "USER": players.ErrNotFound, "PAYMENT": payments.ErrNotFound} {
		got, err := subjectsWith(notFound).CaseSubject(context.Background(), kind, "id")
		if err != nil || got != nil {
			t.Errorf("%s: got %#v err=%v, want nil, nil", kind, got, err)
		}
	}
	if got, err := subjectsWith(nil).CaseSubject(context.Background(), "SOMETHING_NEW", "id"); got != nil || err != nil {
		t.Errorf("unknown kind: got %#v err=%v", got, err)
	}
	failure := errors.New("database down")
	if _, err := subjectsWith(failure).CaseSubject(context.Background(), "MATCH", "id"); !errors.Is(err, failure) {
		t.Errorf("a read failure must surface as an error, got %v", err)
	}
}
