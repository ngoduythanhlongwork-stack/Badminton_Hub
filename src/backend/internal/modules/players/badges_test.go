package players

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
)

var badgeBase = time.Date(2026, 11, 1, 20, 0, 0, 0, time.UTC)

func attendedAt(day int, coPlayers ...string) AttendedMatch {
	return AttendedMatch{MatchID: fmt.Sprintf("m%02d", day), EndedAt: badgeBase.AddDate(0, 0, day), CoPlayerIDs: coPlayers}
}

func badgeByCode(t *testing.T, badges []Badge, code BadgeCode) Badge {
	t.Helper()
	for _, badge := range badges {
		if badge.Code == code {
			return badge
		}
	}
	t.Fatalf("badge %s missing from %+v", code, badges)
	return Badge{}
}

func assertBadge(t *testing.T, got Badge, earned bool, progress, target int, earnedAt *time.Time) {
	t.Helper()
	if got.Earned != earned || got.Progress != progress || got.Target != target {
		t.Fatalf("%s: earned=%v progress=%d/%d, want earned=%v progress=%d/%d", got.Code, got.Earned, got.Progress, got.Target, earned, progress, target)
	}
	if (got.EarnedAt == nil) != (earnedAt == nil) || got.EarnedAt != nil && !got.EarnedAt.Equal(*earnedAt) {
		t.Fatalf("%s: earnedAt=%v, want %v", got.Code, got.EarnedAt, earnedAt)
	}
}

func at(day int) *time.Time {
	value := badgeBase.AddDate(0, 0, day)
	return &value
}

// A new player sees all four badges with their targets, so the profile can
// show what is still ahead; nothing is earned without play.
func TestComputeBadgesForNewPlayerListsAllFourUnearned(t *testing.T) {
	badges := ComputeBadges("me", PlayFacts{})
	want := []BadgeCode{BadgeFirstMatch, BadgePresent10, BadgeNewPartners, BadgeSteadyHost}
	if len(badges) != len(want) {
		t.Fatalf("badges=%+v", badges)
	}
	targets := map[BadgeCode]int{BadgeFirstMatch: 1, BadgePresent10: 10, BadgeNewPartners: 10, BadgeSteadyHost: 5}
	for i, code := range want {
		if badges[i].Code != code {
			t.Fatalf("badge[%d]=%s, want %s (fixed order)", i, badges[i].Code, code)
		}
		assertBadge(t, badges[i], false, 0, targets[code], nil)
	}
}

// The date earned is when the qualifying match ended, not when the profile
// was read, and progress never shows more than the target.
func TestAttendanceBadgesEarnAtTheQualifyingMatchAndCapProgress(t *testing.T) {
	var attended []AttendedMatch
	// Given out of order: the tenth match by time is day 10, not the tenth listed.
	for day := 12; day >= 1; day-- {
		attended = append(attended, attendedAt(day))
	}
	badges := ComputeBadges("me", PlayFacts{Attended: attended})
	assertBadge(t, badgeByCode(t, badges, BadgeFirstMatch), true, 1, 1, at(1))
	assertBadge(t, badgeByCode(t, badges, BadgePresent10), true, 10, 10, at(10))
}

// "10 distinct matches": the same match reported twice counts once.
func TestPresent10CountsDistinctMatches(t *testing.T) {
	var attended []AttendedMatch
	for day := 1; day <= 9; day++ {
		attended = append(attended, attendedAt(day), attendedAt(day))
	}
	badges := ComputeBadges("me", PlayFacts{Attended: attended})
	assertBadge(t, badgeByCode(t, badges, BadgePresent10), false, 9, 10, nil)
}

// NEW_PARTNERS rewards playing with new people: the same partner at many
// matches is one person, and the player never counts as their own partner.
func TestNewPartnersCountsDistinctOtherPeople(t *testing.T) {
	attended := []AttendedMatch{
		attendedAt(1, "me", "a", "b", "c"),
		attendedAt(2, "a", "b", "c", "me"),
		attendedAt(3, "a", "d", ""),
		attendedAt(4, "e", "f", "g", "h"),
	}
	badges := ComputeBadges("me", PlayFacts{Attended: attended})
	assertBadge(t, badgeByCode(t, badges, BadgeNewPartners), false, 8, 10, nil)

	attended = append(attended, attendedAt(6, "k", "l", "m"), attendedAt(5, "i", "a"))
	badges = ComputeBadges("me", PlayFacts{Attended: attended})
	// a..h (8) + i on day 5 = 9; k on day 6 is the tenth person.
	assertBadge(t, badgeByCode(t, badges, BadgeNewPartners), true, 10, 10, at(6))
}

// Hosting a match that never completed (cancelled, or still open) does not
// count; the composition only passes COMPLETED hosted matches, and the fifth
// one by end time earns the badge.
func TestSteadyHostNeedsFiveCompletedHostedMatches(t *testing.T) {
	hosted := []HostedMatch{}
	for day := 4; day >= 1; day-- {
		hosted = append(hosted, HostedMatch{MatchID: fmt.Sprintf("h%d", day), EndedAt: badgeBase.AddDate(0, 0, day)})
	}
	badges := ComputeBadges("me", PlayFacts{HostedCompleted: hosted})
	assertBadge(t, badgeByCode(t, badges, BadgeSteadyHost), false, 4, 5, nil)
	// Hosting is not attending.
	assertBadge(t, badgeByCode(t, badges, BadgeFirstMatch), false, 0, 1, nil)

	hosted = append(hosted, HostedMatch{MatchID: "h4", EndedAt: badgeBase.AddDate(0, 0, 4)}, HostedMatch{MatchID: "h7", EndedAt: badgeBase.AddDate(0, 0, 7)}, HostedMatch{MatchID: "h9", EndedAt: badgeBase.AddDate(0, 0, 9)})
	badges = ComputeBadges("me", PlayFacts{HostedCompleted: hosted})
	assertBadge(t, badgeByCode(t, badges, BadgeSteadyHost), true, 5, 5, at(7))
}

func TestEarnedOnlyHidesUnearnedBadges(t *testing.T) {
	badges := ComputeBadges("me", PlayFacts{Attended: []AttendedMatch{attendedAt(1, "a")}})
	earned := EarnedOnly(badges)
	if len(earned) != 1 || earned[0].Code != BadgeFirstMatch {
		t.Fatalf("earned=%+v", earned)
	}
	if got := EarnedOnly(ComputeBadges("me", PlayFacts{})); got == nil || len(got) != 0 {
		t.Fatalf("no badges must be an empty, non-nil list: %#v", got)
	}
}

// Badges default to private; only a finished public profile can show them,
// matching GET /players/{id}.
func TestBadgeVisibilityFollowsTheOptInAndThePublicProfile(t *testing.T) {
	ctx := context.Background()
	repository := &memoryRepository{}
	service, err := NewService(repository, fixedClock{time.Date(2026, 12, 8, 0, 0, 0, 0, time.UTC)}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.BadgeVisibility(ctx, "p1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown player err=%v", err)
	}
	repository.profile = &OwnerProfile{AccountID: "p1", Status: OnboardingInProgress, BadgesPublic: true}
	if _, err := service.BadgeVisibility(ctx, "p1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unfinished player err=%v", err)
	}
	repository.profile.Status = OnboardingComplete
	repository.profile.BadgesPublic = false
	if visible, err := service.BadgeVisibility(ctx, "p1"); err != nil || visible {
		t.Fatalf("opted out: visible=%v err=%v", visible, err)
	}
	repository.profile.BadgesPublic = true
	if visible, err := service.BadgeVisibility(ctx, "p1"); err != nil || !visible {
		t.Fatalf("opted in: visible=%v err=%v", visible, err)
	}
}
