package main

import (
	"context"
	"errors"
	"testing"
	"time"

	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/players"
)

type fakePlayHistory struct {
	history matches.PlayHistory
	reads   int
}

func (f *fakePlayHistory) PlayHistory(context.Context, string) (matches.PlayHistory, error) {
	f.reads++
	return f.history, nil
}

type fakeVisibility struct {
	visible bool
	err     error
}

func (f fakeVisibility) BadgeVisibility(context.Context, string) (bool, error) {
	return f.visible, f.err
}

func oneAttendedMatch() matches.PlayHistory {
	return matches.PlayHistory{Attended: []matches.AttendedMatch{{MatchID: "m1", EndedAt: time.Date(2026, 11, 1, 20, 0, 0, 0, time.UTC), CoPlayerIDs: []string{"a"}}}}
}

func TestOwnBadgesMapsMatchesFactsIntoAllFourBadges(t *testing.T) {
	history := &fakePlayHistory{history: oneAttendedMatch()}
	badges, err := playBadges{history: history, profiles: fakeVisibility{}}.OwnBadges(context.Background(), "me")
	if err != nil || len(badges) != 4 {
		t.Fatalf("badges=%+v err=%v", badges, err)
	}
	if first := badges[0]; first.Code != players.BadgeFirstMatch || !first.Earned || first.EarnedAt == nil || !first.EarnedAt.Equal(time.Date(2026, 11, 1, 20, 0, 0, 0, time.UTC)) {
		t.Fatalf("first match=%+v", first)
	}
	if partners := badges[2]; partners.Code != players.BadgeNewPartners || partners.Progress != 1 {
		t.Fatalf("partners=%+v", partners)
	}
}

// Badges are private by default: with the toggle off nobody else sees any,
// and the play history is not even read.
func TestPublicBadgesRespectTheOwnersChoice(t *testing.T) {
	ctx := context.Background()
	history := &fakePlayHistory{history: oneAttendedMatch()}
	hidden, err := playBadges{history: history, profiles: fakeVisibility{visible: false}}.PublicBadges(ctx, "p1")
	if err != nil || hidden == nil || len(hidden) != 0 || history.reads != 0 {
		t.Fatalf("hidden=%#v err=%v reads=%d", hidden, err, history.reads)
	}
	shown, err := playBadges{history: history, profiles: fakeVisibility{visible: true}}.PublicBadges(ctx, "p1")
	if err != nil || len(shown) != 1 || shown[0].Code != players.BadgeFirstMatch || !shown[0].Earned {
		t.Fatalf("shown=%+v err=%v (only earned badges)", shown, err)
	}
	_, err = playBadges{history: history, profiles: fakeVisibility{err: players.ErrNotFound}}.PublicBadges(ctx, "p1")
	if !errors.Is(err, players.ErrNotFound) {
		t.Fatalf("unknown player err=%v, want players.ErrNotFound so the API answers 404", err)
	}
}
