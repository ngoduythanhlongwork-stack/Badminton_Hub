package outbox

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"badmintonhub/internal/platform/clock"
	"badmintonhub/internal/platform/id"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Enqueue must receive the business transaction. This guarantees the domain
// write and its durable delivery obligation commit or roll back together.
func Enqueue(ctx context.Context, tx pgx.Tx, topic, idempotencyKey string, payload any, occurredAt time.Time) (string, error) {
	if tx == nil || topic == "" || idempotencyKey == "" {
		return "", errors.New("transaction, topic, and idempotency key are required")
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("encode outbox payload: %w", err)
	}
	messageID, err := id.New()
	if err != nil {
		return "", err
	}
	var storedID string
	err = tx.QueryRow(ctx, `INSERT INTO platform.outbox_messages
        (id, topic, payload, idempotency_key, occurred_at, available_at)
        VALUES ($1,$2,$3,$4,$5,$5)
        ON CONFLICT (topic, idempotency_key) DO UPDATE SET topic=EXCLUDED.topic
        RETURNING id`, messageID, topic, body, idempotencyKey, occurredAt.UTC()).Scan(&storedID)
	if err != nil {
		return "", fmt.Errorf("enqueue outbox message: %w", err)
	}
	return storedID, nil
}

type Message struct {
	ID             string
	Topic          string
	Payload        json.RawMessage
	IdempotencyKey string
	OccurredAt     time.Time
	Attempt        int
	LeaseToken     string
}

// Handler can receive the same message more than once after a crash or lease
// expiry. It must make its externally visible effect idempotent using Message.ID
// or IdempotencyKey.
type Handler func(context.Context, Message) error

type Worker struct {
	Pool         *pgxpool.Pool
	Handlers     map[string]Handler
	Logger       *slog.Logger
	Clock        clock.Clock
	PollInterval time.Duration
	Lease        time.Duration
	BatchSize    int
	// MaxAttempts is the number of failed deliveries after which a message is
	// dead-lettered instead of retried. Default 10.
	MaxAttempts int
	// HandlerTimeout bounds one handler call. It must be shorter than Lease.
	// Default 20s.
	HandlerTimeout time.Duration
}

func (w Worker) Run(ctx context.Context) error {
	if err := w.defaults(); err != nil {
		return err
	}
	timer := time.NewTimer(0)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-timer.C:
			if err := w.processBatch(ctx); err != nil && !errors.Is(err, context.Canceled) {
				w.Logger.Error("outbox batch failed", "error", err)
			}
			timer.Reset(w.PollInterval)
		}
	}
}

func (w *Worker) defaults() error {
	if w.Pool == nil {
		return errors.New("outbox pool is required")
	}
	if w.Logger == nil {
		w.Logger = slog.Default()
	}
	if w.Clock == nil {
		w.Clock = clock.System{}
	}
	if w.PollInterval <= 0 {
		w.PollInterval = time.Second
	}
	if w.Lease <= 0 {
		w.Lease = 30 * time.Second
	}
	if w.BatchSize <= 0 {
		w.BatchSize = 20
	}
	if w.MaxAttempts <= 0 {
		w.MaxAttempts = 10
	}
	if w.HandlerTimeout <= 0 {
		w.HandlerTimeout = 20 * time.Second
	}
	if w.HandlerTimeout >= w.Lease {
		return errors.New("outbox handler timeout must be shorter than the lease")
	}
	return nil
}

func (w Worker) processBatch(ctx context.Context) error {
	messages, err := w.claim(ctx)
	if err != nil {
		return err
	}
	for _, message := range messages {
		// One lease covers the whole claimed batch, so earlier slow handlers
		// must not let later messages' leases lapse. Re-stamp right before running.
		owned, err := w.extendLease(ctx, message)
		if err != nil {
			return err
		}
		if !owned {
			w.Logger.Warn("outbox lease no longer held; skipping message", "message_id", message.ID, "topic", message.Topic)
			continue
		}
		handler, ok := w.Handlers[message.Topic]
		if !ok {
			err = fmt.Errorf("no handler registered for topic %q", message.Topic)
		} else {
			handlerCtx, cancel := context.WithTimeout(ctx, w.HandlerTimeout)
			err = handler(handlerCtx, message)
			cancel()
		}
		if err == nil {
			err = w.complete(ctx, message)
		} else if message.Attempt >= w.MaxAttempts {
			w.Logger.Error("outbox message dead-lettered", "message_id", message.ID, "topic", message.Topic, "attempt", message.Attempt)
			err = w.bury(ctx, message, err)
		} else {
			w.Logger.Warn("outbox handler failed", "message_id", message.ID, "topic", message.Topic, "attempt", message.Attempt)
			err = w.retry(ctx, message, err)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func (w Worker) claim(ctx context.Context) ([]Message, error) {
	now := w.Clock.Now().UTC()
	leaseToken, err := id.New()
	if err != nil {
		return nil, err
	}
	rows, err := w.Pool.Query(ctx, `WITH candidates AS (
        SELECT id FROM platform.outbox_messages
        WHERE (status='pending' AND available_at <= $1)
           OR (status='processing' AND lease_until <= $1)
        ORDER BY available_at, occurred_at
        FOR UPDATE SKIP LOCKED LIMIT $2
    )
    UPDATE platform.outbox_messages o
    SET status='processing', lease_token=$3, lease_until=$4,
        attempt_count=attempt_count+1, last_error=NULL
    FROM candidates c WHERE o.id=c.id
    RETURNING o.id, o.topic, o.payload, o.idempotency_key, o.occurred_at,
              o.attempt_count, o.lease_token`, now, w.BatchSize, leaseToken, now.Add(w.Lease))
	if err != nil {
		return nil, fmt.Errorf("claim outbox messages: %w", err)
	}
	defer rows.Close()
	var messages []Message
	for rows.Next() {
		var message Message
		if err := rows.Scan(&message.ID, &message.Topic, &message.Payload, &message.IdempotencyKey, &message.OccurredAt, &message.Attempt, &message.LeaseToken); err != nil {
			return nil, fmt.Errorf("scan outbox message: %w", err)
		}
		messages = append(messages, message)
	}
	return messages, rows.Err()
}

func (w Worker) complete(ctx context.Context, message Message) error {
	tag, err := w.Pool.Exec(ctx, `UPDATE platform.outbox_messages
        SET status='processed', processed_at=$1, lease_token=NULL, lease_until=NULL
        WHERE id=$2 AND status='processing' AND lease_token=$3`, w.Clock.Now().UTC(), message.ID, message.LeaseToken)
	if err != nil {
		return fmt.Errorf("complete outbox message: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return errors.New("outbox lease lost before completion")
	}
	return nil
}

// extendLease re-stamps the lease of a message this worker still owns. It
// reports false when another worker has taken the message over.
func (w Worker) extendLease(ctx context.Context, message Message) (bool, error) {
	tag, err := w.Pool.Exec(ctx, `UPDATE platform.outbox_messages
        SET lease_until=$1
        WHERE id=$2 AND status='processing' AND lease_token=$3`, w.Clock.Now().UTC().Add(w.Lease), message.ID, message.LeaseToken)
	if err != nil {
		return false, fmt.Errorf("extend outbox lease: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

func truncateError(err error) string {
	text := err.Error()
	if len(text) > 500 {
		text = text[:500]
	}
	return strings.ToValidUTF8(text, "")
}

// bury moves a message that exhausted its attempts to the dead state so it no
// longer blocks or loops; operators requeue it manually after fixing the cause.
func (w Worker) bury(ctx context.Context, message Message, handlerErr error) error {
	now := w.Clock.Now().UTC()
	tag, err := w.Pool.Exec(ctx, `UPDATE platform.outbox_messages
        SET status='dead', dead_at=$1, lease_token=NULL, lease_until=NULL, last_error=$2
        WHERE id=$3 AND status='processing' AND lease_token=$4`, now, truncateError(handlerErr), message.ID, message.LeaseToken)
	if err != nil {
		return fmt.Errorf("dead-letter outbox message: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return errors.New("outbox lease lost before dead-lettering")
	}
	return nil
}

// Purge deletes at most limit processed messages older than before.
func Purge(ctx context.Context, pool *pgxpool.Pool, before time.Time, limit int) (int64, error) {
	if limit <= 0 {
		return 0, errors.New("purge limit must be positive")
	}
	tag, err := pool.Exec(ctx, `DELETE FROM platform.outbox_messages
        WHERE id IN (
            SELECT id FROM platform.outbox_messages
            WHERE status='processed' AND processed_at < $1
            ORDER BY processed_at LIMIT $2
        )`, before.UTC(), limit)
	if err != nil {
		return 0, fmt.Errorf("purge outbox messages: %w", err)
	}
	return tag.RowsAffected(), nil
}

// Stats is a point-in-time view of the outbox backlog.
type Stats struct {
	Pending              int64
	Dead                 int64
	OldestPendingSeconds float64
}

// ReadStats counts pending and dead messages and the age of the oldest pending
// message that is already due.
func ReadStats(ctx context.Context, pool *pgxpool.Pool, now time.Time) (Stats, error) {
	var stats Stats
	err := pool.QueryRow(ctx, `SELECT
            count(*) FILTER (WHERE status='pending'),
            count(*) FILTER (WHERE status='dead'),
            COALESCE(EXTRACT(EPOCH FROM ($1::timestamptz - min(available_at) FILTER (WHERE status='pending' AND available_at <= $1))), 0)::float8
        FROM platform.outbox_messages WHERE status IN ('pending','dead')`, now.UTC()).
		Scan(&stats.Pending, &stats.Dead, &stats.OldestPendingSeconds)
	if err != nil {
		return Stats{}, fmt.Errorf("read outbox stats: %w", err)
	}
	return stats, nil
}

// retryAfterError carries a handler's minimum delay before the next attempt.
type retryAfterError struct {
	err   error
	delay time.Duration
}

func (e *retryAfterError) Error() string { return e.err.Error() }
func (e *retryAfterError) Unwrap() error { return e.err }

// RetryAfter marks a handler failure that should not be retried for at least
// delay. The worker waits the longer of delay and its own backoff; attempts,
// leases and dead-lettering are unchanged. errors.Is/As/Unwrap see through it.
func RetryAfter(err error, delay time.Duration) error {
	if err == nil {
		err = errors.New("retry requested")
	}
	return &retryAfterError{err: err, delay: delay}
}

// RequestedDelay reports the delay a RetryAfter anywhere in err's chain asks for.
func RequestedDelay(err error) (time.Duration, bool) {
	var requested *retryAfterError
	if !errors.As(err, &requested) {
		return 0, false
	}
	return requested.delay, true
}

// nextRetryDelay is the default backoff for attempt, lengthened when the
// handler error asks for more with RetryAfter.
func nextRetryDelay(attempt int, handlerErr error) time.Duration {
	delay := retryDelay(attempt)
	if requested, ok := RequestedDelay(handlerErr); ok && requested > delay {
		delay = requested
	}
	return delay
}

func (w Worker) retry(ctx context.Context, message Message, handlerErr error) error {
	delay := nextRetryDelay(message.Attempt, handlerErr)
	errorText := truncateError(handlerErr)
	tag, err := w.Pool.Exec(ctx, `UPDATE platform.outbox_messages
        SET status='pending', available_at=$1, lease_token=NULL, lease_until=NULL, last_error=$2
        WHERE id=$3 AND status='processing' AND lease_token=$4`, w.Clock.Now().UTC().Add(delay), errorText, message.ID, message.LeaseToken)
	if err != nil {
		return fmt.Errorf("release outbox message: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return errors.New("outbox lease lost before retry")
	}
	return nil
}

func retryDelay(attempt int) time.Duration {
	const maximum = 5 * time.Minute
	if attempt <= 1 {
		return time.Second
	}
	delay := time.Second
	for current := 1; current < attempt && delay < maximum; current++ {
		if delay > maximum/2 {
			return maximum
		}
		delay *= 2
	}
	if delay > maximum {
		return maximum
	}
	return delay
}
