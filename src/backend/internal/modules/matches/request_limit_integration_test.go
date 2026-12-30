//go:build integration

package matches

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"
)

// A request reveals the Host's contact, so an account that could ask without
// limit could collect every number on the site (MA-BR12, MA-AC14).
func TestJoinStopsAt20RequestsIn24Hours(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	const player = "e3000000-0000-4000-8000-000000000001"
	host := "e2000000-0000-4000-8000-000000000001"
	start := time.Now().UTC().Truncate(time.Second).Add(72 * time.Hour)
	now := start.Add(-48 * time.Hour)
	match := func(n int) string { return fmt.Sprintf("e1000000-0000-4000-8000-%012d", n) }
	for n := range 26 {
		mode := JoinApproval
		if n%2 == 0 {
			mode = JoinInstant
		}
		// Two hours apart, so an instant join never hits a schedule conflict.
		seededDraft(t, r, match(n), host, start.Add(time.Duration(n)*2*time.Hour), mode)
		if _, err := r.Publish(ctx, host, match(n), now.Add(-time.Hour)); err != nil {
			t.Fatal(err)
		}
	}
	join := func(n int, at time.Time) (Participation, error) {
		return r.Join(ctx, player, match(n), fmt.Sprintf("join-%d", n), at)
	}
	// Older than 24 hours: does not count.
	if _, err := join(25, now.Add(-24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	for n := range 19 {
		p, err := join(n, now)
		if err != nil {
			t.Fatalf("request %d: %v", n+1, err)
		}
		if n < 3 {
			// Withdrawing does not give a request back: the contact was already seen.
			if _, err = r.CancelParticipation(ctx, player, p.ID, fmt.Sprintf("out-%d", n), "Bận", now); err != nil {
				t.Fatal(err)
			}
		}
	}

	// 19 used: of two requests sent together exactly one fits.
	var wg sync.WaitGroup
	ready := make(chan struct{})
	errs := make([]error, 2)
	for i := range errs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-ready
			_, errs[i] = join(19+i, now)
		}()
	}
	close(ready)
	wg.Wait()
	refused := 0
	for _, err := range errs {
		if errors.Is(err, ErrTooManyRequests) {
			refused++
		} else if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	}
	if refused != 1 {
		t.Fatalf("refused=%d of two requests at the limit, errors=%v", refused, errs)
	}

	if _, err := join(21, now); !errors.Is(err, ErrTooManyRequests) {
		t.Fatalf("request 21: error=%v", err)
	}
	if contact, err := r.HostContact(ctx, player, match(21), now); err != nil || contact != "" {
		t.Fatalf("a refused request revealed %q (error=%v)", contact, err)
	}
	if p, err := join(5, now); err != nil || p.MatchID != match(5) {
		t.Fatalf("replaying an earlier request: %+v error=%v", p, err)
	}
	if _, err := join(21, now.Add(24*time.Hour)); err != nil {
		t.Fatalf("a day later: %v", err)
	}
}

// Publishing a match the Host plays in is not a request to anyone.
func TestHostingDoesNotUseUpRequests(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	const host = "e4000000-0000-4000-8000-000000000001"
	start := time.Now().UTC().Truncate(time.Second).Add(72 * time.Hour)
	now := start.Add(-48 * time.Hour)
	for n := range 20 {
		id := fmt.Sprintf("e5000000-0000-4000-8000-%012d", n)
		m := seededDraft(t, r, id, host, start.Add(time.Duration(n)*2*time.Hour), JoinApproval)
		if _, err := r.pool.Exec(ctx, `UPDATE matches.matches SET host_plays=true WHERE id=$1`, m.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := r.Publish(ctx, host, id, now); err != nil {
			t.Fatal(err)
		}
	}
	other := "e6000000-0000-4000-8000-000000000001"
	seededDraft(t, r, other, "e7000000-0000-4000-8000-000000000001", start.Add(100*time.Hour), JoinApproval)
	if _, err := r.Publish(ctx, "e7000000-0000-4000-8000-000000000001", other, now); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Join(ctx, host, other, "as-a-player", now); err != nil {
		t.Fatalf("a host asking to join someone else's match: %v", err)
	}
}
