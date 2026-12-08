package players

import (
	"context"
	"sort"
	"time"
)

// BadgeCode names one of the four play badges (D-26).
type BadgeCode string

const (
	BadgeFirstMatch  BadgeCode = "FIRST_MATCH"
	BadgePresent10   BadgeCode = "PRESENT_10"
	BadgeNewPartners BadgeCode = "NEW_PARTNERS"
	BadgeSteadyHost  BadgeCode = "STEADY_HOST"
)

// Badge is computed on every read. Progress is capped at Target, and EarnedAt
// is when the match that met the condition ended, not when it was read.
type Badge struct {
	Code     BadgeCode
	Earned   bool
	Progress int
	Target   int
	EarnedAt *time.Time
}

// PlayFacts is what the Matches module reports about one account. Players does
// not read match tables; the composition root maps Matches' answer into this.
type PlayFacts struct {
	// Attended lists ended matches the account was present at (checked in or
	// completed), with the other accounts also present there.
	Attended []AttendedMatch
	// HostedCompleted lists matches the account hosted that reached COMPLETED.
	HostedCompleted []HostedMatch
}

type AttendedMatch struct {
	MatchID     string
	EndedAt     time.Time
	CoPlayerIDs []string
}

type HostedMatch struct {
	MatchID string
	EndedAt time.Time
}

const (
	firstMatchTarget  = 1
	present10Target   = 10
	newPartnersTarget = 10
	steadyHostTarget  = 5
)

// ComputeBadges returns the four badges in their fixed order, earned or not.
// Every condition only grows with more play, so a badge stays earned unless
// the attendance it rests on is corrected (D-18).
func ComputeBadges(accountID string, facts PlayFacts) []Badge {
	attended := uniqueAttended(facts.Attended)
	attendedEnds := make([]time.Time, len(attended))
	for i, match := range attended {
		attendedEnds[i] = match.EndedAt
	}
	hosted := uniqueHosted(facts.HostedCompleted)
	hostedEnds := make([]time.Time, len(hosted))
	for i, match := range hosted {
		hostedEnds[i] = match.EndedAt
	}
	return []Badge{
		countBadge(BadgeFirstMatch, firstMatchTarget, attendedEnds),
		countBadge(BadgePresent10, present10Target, attendedEnds),
		newPartnersBadge(accountID, attended),
		countBadge(BadgeSteadyHost, steadyHostTarget, hostedEnds),
	}
}

// EarnedOnly is what another person may see: earned badges, in order.
func EarnedOnly(badges []Badge) []Badge {
	earned := make([]Badge, 0, len(badges))
	for _, badge := range badges {
		if badge.Earned {
			earned = append(earned, badge)
		}
	}
	return earned
}

// BadgeVisibility reports whether the player shows earned badges to others.
// Like GetPublicProfile, an unknown or unfinished profile is ErrNotFound.
func (s *Service) BadgeVisibility(ctx context.Context, playerID string) (bool, error) {
	profile, err := s.repository.Get(ctx, playerID)
	if err != nil {
		return false, err
	}
	if profile.Status != OnboardingComplete {
		return false, ErrNotFound
	}
	return profile.BadgesPublic, nil
}

// countBadge expects ends in chronological order; the target-th one earned it.
func countBadge(code BadgeCode, target int, ends []time.Time) Badge {
	badge := Badge{Code: code, Target: target, Progress: min(len(ends), target)}
	if len(ends) >= target {
		earnedAt := ends[target-1].UTC()
		badge.Earned, badge.EarnedAt = true, &earnedAt
	}
	return badge
}

// newPartnersBadge counts distinct other people present at the same matches,
// earned at the match where the tenth new person joined the count.
func newPartnersBadge(accountID string, attended []AttendedMatch) Badge {
	badge := Badge{Code: BadgeNewPartners, Target: newPartnersTarget}
	partners := map[string]struct{}{}
	for _, match := range attended {
		for _, partner := range match.CoPlayerIDs {
			if partner == "" || partner == accountID {
				continue
			}
			partners[partner] = struct{}{}
		}
		if badge.EarnedAt == nil && len(partners) >= newPartnersTarget {
			earnedAt := match.EndedAt.UTC()
			badge.Earned, badge.EarnedAt = true, &earnedAt
		}
	}
	badge.Progress = min(len(partners), newPartnersTarget)
	return badge
}

// uniqueAttended keeps one entry per match, ordered by end time then id.
func uniqueAttended(matches []AttendedMatch) []AttendedMatch {
	seen := map[string]struct{}{}
	result := make([]AttendedMatch, 0, len(matches))
	for _, match := range matches {
		if _, duplicate := seen[match.MatchID]; duplicate {
			continue
		}
		seen[match.MatchID] = struct{}{}
		result = append(result, match)
	}
	sort.SliceStable(result, func(i, j int) bool {
		return chronological(result[i].EndedAt, result[i].MatchID, result[j].EndedAt, result[j].MatchID)
	})
	return result
}

func uniqueHosted(matches []HostedMatch) []HostedMatch {
	seen := map[string]struct{}{}
	result := make([]HostedMatch, 0, len(matches))
	for _, match := range matches {
		if _, duplicate := seen[match.MatchID]; duplicate {
			continue
		}
		seen[match.MatchID] = struct{}{}
		result = append(result, match)
	}
	sort.SliceStable(result, func(i, j int) bool {
		return chronological(result[i].EndedAt, result[i].MatchID, result[j].EndedAt, result[j].MatchID)
	})
	return result
}

func chronological(leftAt time.Time, leftID string, rightAt time.Time, rightID string) bool {
	if !leftAt.Equal(rightAt) {
		return leftAt.Before(rightAt)
	}
	return leftID < rightID
}
