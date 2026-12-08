package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/netip"
	"testing"
	"time"

	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/players"
)

func TestSkillRankUsesApprovedOrdering(t *testing.T) {
	levels := []players.SkillLevel{players.SkillBeginner, players.SkillBeginnerPlus, players.SkillIntermediate, players.SkillIntermediatePlus, players.SkillAdvanced, players.SkillCompetitive}
	for index, level := range levels {
		if got := skillRank(level); got != index+1 {
			t.Fatalf("level=%s rank=%d", level, got)
		}
	}
	if got := skillRank(players.SkillLevel("UNKNOWN")); got != 0 {
		t.Fatalf("unknown rank=%d", got)
	}
}

func TestWarnMissingTrustedProxiesOnlyInProductionWithoutProxies(t *testing.T) {
	proxies := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}
	for _, tc := range []struct {
		environment string
		proxies     []netip.Prefix
		want        bool
	}{
		{"production", nil, true},
		{"production", []netip.Prefix{}, true},
		{"production", proxies, false},
		{"staging", nil, false},
		{"development", nil, false},
		{"test", nil, false},
	} {
		if got := warnMissingTrustedProxies(tc.environment, tc.proxies); got != tc.want {
			t.Errorf("environment=%q proxies=%v: warn=%v, want %v", tc.environment, tc.proxies, got, tc.want)
		}
	}
}

func TestMaintenanceRunsImmediatelyAndStops(t *testing.T) {
	called := make(chan struct{}, 1)
	worker := startMaintenance(context.Background(), func(context.Context) error {
		select {
		case called <- struct{}{}:
		default:
		}
		return nil
	}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	select {
	case <-called:
	case <-time.After(time.Second):
		t.Fatal("maintenance did not run immediately")
	}
	if err := worker.Stop(time.Second); err != nil {
		t.Fatal(err)
	}
}

// holdRepository fakes only ExtendHold; every other repository method is left
// nil and would panic if the adapter ever called it.
type holdRepository struct {
	matches.Repository
	matches.R2Repository
	err error
}

func (r holdRepository) ExtendHold(context.Context, string, string, time.Time) (matches.Participation, error) {
	return matches.Participation{}, r.err
}

type nilMatchContracts struct {
	matches.PublishEligibility
	matches.JoinEligibility
	matches.VenueCatalog
}

// The transfer-reported outbox message retries until it is dead-lettered when
// the adapter returns an error, so only outcomes that will never change on a
// retry may be swallowed: an expired hold, and a participation that never had
// a hold (a match with a fee but no deposit). An unknown participation or a
// database failure must still surface.
func TestApplyTransferReportSwallowsOnlyPermanentHoldOutcomes(t *testing.T) {
	failure := errors.New("database unavailable")
	for _, tc := range []struct {
		name    string
		repoErr error
		want    error
	}{
		{"applied", nil, nil},
		{"hold expired", matches.ErrHoldExpired, nil},
		{"no hold for a fee-only match", fmt.Errorf("extend: %w", matches.ErrNoHold), nil},
		{"unknown participation", matches.ErrNotFound, matches.ErrNotFound},
		{"database failure", failure, failure},
	} {
		t.Run(tc.name, func(t *testing.T) {
			contracts := nilMatchContracts{}
			service, err := matches.NewService(holdRepository{err: tc.repoErr}, contracts, contracts, contracts, nil)
			if err != nil {
				t.Fatal(err)
			}
			got := matchSettlement{matches: service}.ApplyTransferReport(context.Background(), "player", "participation", time.Now())
			if !errors.Is(got, tc.want) || (tc.want == nil && got != nil) {
				t.Fatalf("error=%v, want %v", got, tc.want)
			}
		})
	}
}
