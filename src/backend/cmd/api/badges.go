package main

import (
	"context"
	"fmt"

	"badmintonhub/internal/httpapi"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/players"
)

// The read contracts play badges use, one per owning module.
type (
	playHistories interface {
		PlayHistory(context.Context, string) (matches.PlayHistory, error)
	}
	badgeVisibilities interface {
		BadgeVisibility(context.Context, string) (bool, error)
	}
)

// playBadges computes D-26 badges from Matches' play history and applies the
// Players visibility choice; neither module reads the other's tables.
type playBadges struct {
	history  playHistories
	profiles badgeVisibilities
}

var _ httpapi.BadgeReader = playBadges{}

func (b playBadges) OwnBadges(ctx context.Context, accountID string) ([]players.Badge, error) {
	history, err := b.history.PlayHistory(ctx, accountID)
	if err != nil {
		return nil, fmt.Errorf("reading play history: %w", err)
	}
	return players.ComputeBadges(accountID, playFacts(history)), nil
}

// PublicBadges reads the play history only when the owner has opted in.
func (b playBadges) PublicBadges(ctx context.Context, playerID string) ([]players.Badge, error) {
	visible, err := b.profiles.BadgeVisibility(ctx, playerID)
	if err != nil {
		return nil, fmt.Errorf("reading badge visibility: %w", err)
	}
	if !visible {
		return []players.Badge{}, nil
	}
	badges, err := b.OwnBadges(ctx, playerID)
	if err != nil {
		return nil, err
	}
	return players.EarnedOnly(badges), nil
}

func playFacts(history matches.PlayHistory) players.PlayFacts {
	facts := players.PlayFacts{
		Attended:        make([]players.AttendedMatch, 0, len(history.Attended)),
		HostedCompleted: make([]players.HostedMatch, 0, len(history.HostedCompleted)),
	}
	for _, match := range history.Attended {
		facts.Attended = append(facts.Attended, players.AttendedMatch{MatchID: match.MatchID, EndedAt: match.EndedAt, CoPlayerIDs: match.CoPlayerIDs})
	}
	for _, match := range history.HostedCompleted {
		facts.HostedCompleted = append(facts.HostedCompleted, players.HostedMatch{MatchID: match.MatchID, EndedAt: match.EndedAt})
	}
	return facts
}
