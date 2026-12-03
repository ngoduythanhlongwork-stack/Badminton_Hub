//go:build integration

package outbox

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"badmintonhub/internal/platform/clock"
	"badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestEnqueueAndHandleTransactionally(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool)
	if err != nil {
		t.Fatal(err)
	}
	if err := runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	rolledBack, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Enqueue(ctx, rolledBack, "sample.created", "rolled-back", map[string]string{"value": "discard"}, now); err != nil {
		t.Fatal(err)
	}
	if err := rolledBack.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	var rolledBackCount int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM platform.outbox_messages WHERE idempotency_key='rolled-back'").Scan(&rolledBackCount); err != nil {
		t.Fatal(err)
	}
	if rolledBackCount != 0 {
		t.Fatalf("rolled-back transaction left %d outbox rows", rolledBackCount)
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	first, err := Enqueue(ctx, tx, "sample.created", "sample-1", map[string]string{"value": "ok"}, now)
	if err != nil {
		t.Fatal(err)
	}
	second, err := Enqueue(ctx, tx, "sample.created", "sample-1", map[string]string{"value": "duplicate"}, now)
	if err != nil {
		t.Fatal(err)
	}
	if first != second {
		t.Fatal("same idempotency key must return the existing message")
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	var handled atomic.Int32
	var startedOnce sync.Once
	handlerStarted := make(chan struct{})
	releaseHandler := make(chan struct{})
	worker := Worker{
		Pool: pool, Clock: clock.Fixed{Time: now}, Logger: slog.New(slog.NewTextHandler(io.Discard, nil)),
		Handlers: map[string]Handler{"sample.created": func(_ context.Context, message Message) error {
			call := handled.Add(1)
			startedOnce.Do(func() { close(handlerStarted) })
			if message.ID != first || message.IdempotencyKey != "sample-1" {
				return fmt.Errorf("unexpected message: %+v", message)
			}
			if call == 1 {
				<-releaseHandler
			}
			return nil
		}},
	}
	if err := worker.defaults(); err != nil {
		t.Fatal(err)
	}
	firstDone := make(chan error, 1)
	go func() { firstDone <- worker.processBatch(ctx) }()
	<-handlerStarted
	// A second worker must skip the unexpired row claimed by the first worker.
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	close(releaseHandler)
	if err := <-firstDone; err != nil {
		t.Fatal(err)
	}
	if handled.Load() != 1 {
		t.Fatalf("handled=%d, want 1", handled.Load())
	}
	var status string
	if err := pool.QueryRow(ctx, "SELECT status FROM platform.outbox_messages WHERE id=$1", first).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "processed" {
		t.Fatalf("status=%s", status)
	}
}

type testClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *testClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *testClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

func migratedPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	pool := testdb.Open(t)
	runner, err := migrations.NewRunner(pool)
	if err != nil {
		t.Fatal(err)
	}
	if err := runner.Up(context.Background()); err != nil {
		t.Fatal(err)
	}
	return pool
}

func enqueueOne(t *testing.T, pool *pgxpool.Pool, topic, key string, at time.Time) string {
	t.Helper()
	ctx := context.Background()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	messageID, err := Enqueue(ctx, tx, topic, key, map[string]string{"k": key}, at)
	if err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	return messageID
}

func quietLogger() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func TestPoisonMessageGoesDeadAndDoesNotBlockOthers(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	start := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	clk := &testClock{t: start}
	poison := enqueueOne(t, pool, "a", "poison", start)
	good := enqueueOne(t, pool, "b", "good", start)
	var poisonCalls atomic.Int32
	worker := Worker{
		Pool: pool, Clock: clk, Logger: quietLogger(), MaxAttempts: 2,
		Handlers: map[string]Handler{
			"a": func(context.Context, Message) error { poisonCalls.Add(1); return errors.New("always fails") },
			"b": func(context.Context, Message) error { return nil },
		},
	}
	if err := worker.defaults(); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 3; i++ {
		if err := worker.processBatch(ctx); err != nil {
			t.Fatal(err)
		}
		clk.Advance(10 * time.Second)
	}
	var status string
	var deadAt *time.Time
	var attempts int
	if err := pool.QueryRow(ctx, "SELECT status, dead_at, attempt_count FROM platform.outbox_messages WHERE id=$1", poison).Scan(&status, &deadAt, &attempts); err != nil {
		t.Fatal(err)
	}
	if status != "dead" || deadAt == nil || attempts != 2 {
		t.Fatalf("poison status=%s dead_at=%v attempts=%d", status, deadAt, attempts)
	}
	if err := pool.QueryRow(ctx, "SELECT status FROM platform.outbox_messages WHERE id=$1", good).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "processed" {
		t.Fatalf("good status=%s", status)
	}
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	if poisonCalls.Load() != 2 {
		t.Fatalf("poison handler calls=%d, want 2", poisonCalls.Load())
	}
}

func TestRetryAfterDelaysTheNextAttempt(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	start := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	clk := &testClock{t: start}
	slow := enqueueOne(t, pool, "slow", "slow-1", start)
	plain := enqueueOne(t, pool, "plain", "plain-1", start)
	var slowCalls atomic.Int32
	worker := Worker{
		Pool: pool, Clock: clk, Logger: quietLogger(),
		Handlers: map[string]Handler{
			"slow": func(context.Context, Message) error {
				slowCalls.Add(1)
				return RetryAfter(errors.New("relay unavailable"), 10*time.Minute)
			},
			"plain": func(context.Context, Message) error { return errors.New("relay unavailable") },
		},
	}
	if err := worker.defaults(); err != nil {
		t.Fatal(err)
	}
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	availableAt := func(id string) (time.Time, string) {
		t.Helper()
		var at time.Time
		var status string
		if err := pool.QueryRow(ctx, "SELECT available_at, status FROM platform.outbox_messages WHERE id=$1", id).Scan(&at, &status); err != nil {
			t.Fatal(err)
		}
		return at.UTC(), status
	}
	if at, status := availableAt(slow); status != "pending" || at.Before(start.Add(10*time.Minute)) {
		t.Fatalf("RetryAfter message: status=%s available_at=%s, want pending no earlier than %s", status, at, start.Add(10*time.Minute))
	}
	if at, status := availableAt(plain); status != "pending" || !at.Equal(start.Add(time.Second)) {
		t.Fatalf("plain error: status=%s available_at=%s, want the default delay of 1s", status, at)
	}
	clk.Advance(10*time.Minute - time.Second)
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	if slowCalls.Load() != 1 {
		t.Fatalf("handler ran %d times before the requested delay elapsed", slowCalls.Load())
	}
	clk.Advance(time.Second)
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	if slowCalls.Load() != 2 {
		t.Fatalf("handler calls=%d after the requested delay, want 2", slowCalls.Load())
	}
}

func TestHandlerTimeoutReleasesWorker(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	start := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	messageID := enqueueOne(t, pool, "hang", "hang-1", start)
	worker := Worker{
		Pool: pool, Clock: &testClock{t: start}, Logger: quietLogger(), HandlerTimeout: 50 * time.Millisecond,
		Handlers: map[string]Handler{"hang": func(ctx context.Context, _ Message) error {
			<-ctx.Done()
			return ctx.Err()
		}},
	}
	if err := worker.defaults(); err != nil {
		t.Fatal(err)
	}
	began := time.Now()
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	if elapsed := time.Since(began); elapsed > 2*time.Second {
		t.Fatalf("processBatch took %s", elapsed)
	}
	var status string
	var lastError *string
	if err := pool.QueryRow(ctx, "SELECT status, last_error FROM platform.outbox_messages WHERE id=$1", messageID).Scan(&status, &lastError); err != nil {
		t.Fatal(err)
	}
	if status != "pending" || lastError == nil {
		t.Fatalf("status=%s last_error=%v", status, lastError)
	}
}

func TestDefaultsRejectHandlerTimeoutNotBelowLease(t *testing.T) {
	worker := Worker{Pool: &pgxpool.Pool{}, Lease: 10 * time.Second, HandlerTimeout: 10 * time.Second}
	if err := worker.defaults(); err == nil {
		t.Fatal("expected error when HandlerTimeout >= Lease")
	}
}

func TestPurgeDeletesOnlyOldProcessed(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	now := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	oldProcessed := enqueueOne(t, pool, "t", "old-processed", now.Add(-40*24*time.Hour))
	recentProcessed := enqueueOne(t, pool, "t", "recent-processed", now.Add(-24*time.Hour))
	oldPending := enqueueOne(t, pool, "t", "old-pending", now.Add(-40*24*time.Hour))
	for id, at := range map[string]time.Time{oldProcessed: now.Add(-40 * 24 * time.Hour), recentProcessed: now.Add(-24 * time.Hour)} {
		if _, err := pool.Exec(ctx, "UPDATE platform.outbox_messages SET status='processed', processed_at=$2 WHERE id=$1", id, at); err != nil {
			t.Fatal(err)
		}
	}
	deleted, err := Purge(ctx, pool, now.Add(-30*24*time.Hour), 1000)
	if err != nil {
		t.Fatal(err)
	}
	if deleted != 1 {
		t.Fatalf("deleted=%d, want 1", deleted)
	}
	var remaining int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM platform.outbox_messages WHERE id = ANY($1)", []string{recentProcessed, oldPending}).Scan(&remaining); err != nil {
		t.Fatal(err)
	}
	if remaining != 2 {
		t.Fatalf("remaining=%d, want 2", remaining)
	}
}

func TestReadStats(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	now := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	enqueueOne(t, pool, "t", "p1", now.Add(-90*time.Second))
	enqueueOne(t, pool, "t", "p2", now.Add(-10*time.Second))
	deadID := enqueueOne(t, pool, "t", "d1", now.Add(-time.Hour))
	if _, err := pool.Exec(ctx, "UPDATE platform.outbox_messages SET status='dead', dead_at=$2 WHERE id=$1", deadID, now); err != nil {
		t.Fatal(err)
	}
	stats, err := ReadStats(ctx, pool, now)
	if err != nil {
		t.Fatal(err)
	}
	if stats.Pending != 2 || stats.Dead != 1 || stats.OldestPendingSeconds < 89 || stats.OldestPendingSeconds > 91 {
		t.Fatalf("stats=%+v", stats)
	}
}

func TestSlowHandlerDoesNotExpireLaterLeases(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	start := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	clk := &testClock{t: start}
	first := enqueueOne(t, pool, "slow", "m1", start)
	second := enqueueOne(t, pool, "slow", "m2", start)
	var calls atomic.Int32
	var stolen atomic.Int32
	other := Worker{Pool: pool, Clock: clk, Logger: quietLogger(), Lease: 30 * time.Second}
	if err := other.defaults(); err != nil {
		t.Fatal(err)
	}
	worker := Worker{
		Pool: pool, Clock: clk, Logger: quietLogger(), Lease: 30 * time.Second,
		Handlers: map[string]Handler{"slow": func(ctx context.Context, _ Message) error {
			if calls.Add(1) == 1 {
				clk.Advance(31 * time.Second)
				return nil
			}
			claimed, err := other.claim(ctx)
			if err != nil {
				return err
			}
			stolen.Add(int32(len(claimed)))
			return nil
		}},
	}
	if err := worker.defaults(); err != nil {
		t.Fatal(err)
	}
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	if stolen.Load() != 0 {
		t.Fatalf("second worker claimed %d messages while the first was still working", stolen.Load())
	}
	for _, id := range []string{first, second} {
		var status string
		if err := pool.QueryRow(ctx, "SELECT status FROM platform.outbox_messages WHERE id=$1", id).Scan(&status); err != nil {
			t.Fatal(err)
		}
		if status != "processed" {
			t.Fatalf("message %s status=%s", id, status)
		}
	}
}

func TestStolenLeaseIsSkipped(t *testing.T) {
	ctx := context.Background()
	pool := migratedPool(t)
	start := time.Date(2026, 10, 4, 12, 0, 0, 0, time.UTC)
	clk := &testClock{t: start}
	ids := []string{enqueueOne(t, pool, "slow", "m1", start), enqueueOne(t, pool, "slow", "m2", start)}
	var calls atomic.Int32
	worker := Worker{
		Pool: pool, Clock: clk, Logger: quietLogger(), Lease: 30 * time.Second,
		Handlers: map[string]Handler{"slow": func(ctx context.Context, message Message) error {
			if calls.Add(1) > 1 {
				return errors.New("handler ran for a message whose lease was stolen")
			}
			clk.Advance(31 * time.Second)
			// Another worker takes over the batch's other message once its lease has expired.
			// Done by direct update so the message being handled keeps its own lease.
			victim := ids[0]
			if message.ID == ids[0] {
				victim = ids[1]
			}
			tag, err := pool.Exec(ctx, `UPDATE platform.outbox_messages
                SET lease_token=gen_random_uuid(), lease_until=$2, attempt_count=attempt_count+1
                WHERE id=$1 AND status='processing' AND lease_until <= $3`, victim, clk.Now().Add(30*time.Second), clk.Now())
			if err != nil {
				return err
			}
			if tag.RowsAffected() != 1 {
				return errors.New("could not steal lease")
			}
			return nil
		}},
	}
	if err := worker.defaults(); err != nil {
		t.Fatal(err)
	}
	if err := worker.processBatch(ctx); err != nil {
		t.Fatal(err)
	}
	if calls.Load() != 1 {
		t.Fatalf("handler calls=%d, want 1", calls.Load())
	}
}
