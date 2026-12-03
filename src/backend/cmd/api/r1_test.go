package main

import (
	"context"
	"io"
	"log/slog"
	"net/netip"
	"testing"
	"time"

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
