package outbox

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

var errRelayDown = errors.New("relay down")

type temporaryError struct{ code int }

func (e temporaryError) Error() string { return fmt.Sprintf("smtp %d", e.code) }

func TestRetryAfterIsTransparentToErrorInspection(t *testing.T) {
	wrapped := RetryAfter(fmt.Errorf("sending: %w", errRelayDown), 10*time.Minute)
	if !errors.Is(wrapped, errRelayDown) {
		t.Fatal("errors.Is does not see through RetryAfter")
	}
	if wrapped.Error() != "sending: relay down" {
		t.Fatalf("Error()=%q", wrapped.Error())
	}
	var temporary temporaryError
	if !errors.As(RetryAfter(temporaryError{code: 421}, time.Minute), &temporary) || temporary.code != 421 {
		t.Fatal("errors.As does not see through RetryAfter")
	}
	if errors.Unwrap(RetryAfter(errRelayDown, time.Minute)) != errRelayDown {
		t.Fatal("Unwrap does not return the handler error")
	}
	if RetryAfter(nil, time.Minute) == nil {
		t.Fatal("RetryAfter(nil) must still request a retry")
	}
}

func TestNextRetryDelayTakesTheLongerOfDefaultAndRequested(t *testing.T) {
	for _, tc := range []struct {
		name    string
		attempt int
		err     error
		want    time.Duration
	}{
		{"plain error keeps the default", 1, errRelayDown, time.Second},
		{"plain error keeps the capped default", 12, errRelayDown, 5 * time.Minute},
		{"requested delay longer than default", 1, RetryAfter(errRelayDown, 10*time.Minute), 10 * time.Minute},
		{"requested delay survives further wrapping", 2, fmt.Errorf("combined: %w", RetryAfter(errRelayDown, time.Minute)), time.Minute},
		{"requested delay shorter than default", 12, RetryAfter(errRelayDown, time.Second), 5 * time.Minute},
	} {
		if got := nextRetryDelay(tc.attempt, tc.err); got != tc.want {
			t.Errorf("%s: delay=%s want=%s", tc.name, got, tc.want)
		}
	}
}

// TestRetryHorizonForTwentyAttempts pins the figure quoted in ADR-016: with
// MaxAttempts 20 a failing message is retried after attempts 1..19, so the
// default delays add up to 511s + 10*300s = 3511s (about 58.5 minutes).
func TestRetryHorizonForTwentyAttempts(t *testing.T) {
	var total time.Duration
	for attempt := 1; attempt < 20; attempt++ {
		total += retryDelay(attempt)
	}
	if total != 3511*time.Second {
		t.Fatalf("horizon=%s", total)
	}
}

func TestRetryDelayIsBoundedExponential(t *testing.T) {
	for _, tc := range []struct {
		attempt int
		want    time.Duration
	}{
		{-1, time.Second},
		{1, time.Second},
		{2, 2 * time.Second},
		{9, 256 * time.Second},
		{10, 5 * time.Minute},
		{1_000_000, 5 * time.Minute},
	} {
		if actual := retryDelay(tc.attempt); actual != tc.want {
			t.Fatalf("attempt %d: delay=%s want=%s", tc.attempt, actual, tc.want)
		}
	}
}
