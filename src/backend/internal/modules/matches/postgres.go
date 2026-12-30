package matches

import (
	"badmintonhub/internal/platform/cursor"
	"badmintonhub/internal/platform/id"
	"badmintonhub/internal/platform/outbox"
	"context"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"time"
)

type PostgresRepository struct{ pool *pgxpool.Pool }

func NewPostgresRepository(p *pgxpool.Pool) *PostgresRepository { return &PostgresRepository{p} }

const insertMatch = `INSERT INTO matches.matches(id,host_id,title,description,venue_id,venue_name,venue_address,venue_area,venue_time_zone,court,start_at,end_at,format,style,rules,min_level,max_level,capacity,fee_minor,currency,join_mode,host_plays,court_attested,court_attested_at,status,created_at,updated_at,cancellation_policy_version,host_contact) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)`

func (r *PostgresRepository) Create(c context.Context, m Match, hostContact string) (Match, error) {
	_, e := r.pool.Exec(c, insertMatch, m.ID, m.HostID, m.Title, m.Description, m.Venue.ID, m.Venue.Name, m.Venue.Address, m.Venue.Area, m.Venue.TimeZone, m.Venue.Court, m.StartAt, m.EndAt, m.Format, m.Style, m.Rules, m.MinLevel, m.MaxLevel, m.Capacity, m.FeeMinor, m.Currency, m.JoinMode, m.HostPlays, m.CourtAttested, m.CourtAttestedAt, m.Status, m.CreatedAt, m.UpdatedAt, m.CancellationPolicyVersion, hostContact)
	return m, e
}
func (r *PostgresRepository) UpdateDraft(c context.Context, m Match, hostContact *string) (Match, error) {
	tag, e := r.pool.Exec(c, `UPDATE matches.matches SET title=$3,description=$4,venue_id=$5,venue_name=$6,venue_address=$7,venue_area=$8,venue_time_zone=$9,court=$10,start_at=$11,end_at=$12,format=$13,style=$14,rules=$15,min_level=$16,max_level=$17,capacity=$18,fee_minor=$19,currency=$20,join_mode=$21,host_plays=$22,court_attested=$23,court_attested_at=$24,updated_at=$25,cancellation_policy_version=$26,host_contact=coalesce($27,host_contact) WHERE id=$1 AND host_id=$2 AND status='DRAFT'`, m.ID, m.HostID, m.Title, m.Description, m.Venue.ID, m.Venue.Name, m.Venue.Address, m.Venue.Area, m.Venue.TimeZone, m.Venue.Court, m.StartAt, m.EndAt, m.Format, m.Style, m.Rules, m.MinLevel, m.MaxLevel, m.Capacity, m.FeeMinor, m.Currency, m.JoinMode, m.HostPlays, m.CourtAttested, m.CourtAttestedAt, m.UpdatedAt, m.CancellationPolicyVersion, hostContact)
	if e != nil {
		return Match{}, e
	}
	if tag.RowsAffected() != 1 {
		return Match{}, ErrForbidden
	}
	m.Status = StatusDraft
	return m, nil
}
func (r *PostgresRepository) OwnedDraft(c context.Context, host, mid string) (Match, error) {
	m, err := r.get(c, r.pool, mid, false, false)
	if err != nil {
		return Match{}, err
	}
	if m.HostID != host || m.Status != StatusDraft {
		return Match{}, ErrForbidden
	}
	return m, nil
}
func (r *PostgresRepository) Publish(c context.Context, host, mid string, now time.Time) (Match, error) {
	tx, e := r.pool.Begin(c)
	if e != nil {
		return Match{}, e
	}
	defer tx.Rollback(context.Background())
	m, e := r.get(c, tx, mid, false, true)
	if e != nil {
		return Match{}, e
	}
	if m.HostID != host || m.Status != StatusDraft {
		return Match{}, ErrForbidden
	}
	m.Status = StatusOpen
	m.UpdatedAt = now
	if m.HostPlays {
		if e = r.reserve(c, tx, host, m); e != nil {
			return Match{}, e
		}
		pid, _ := id.New()
		_, e = tx.Exec(c, `INSERT INTO matches.participations(id,match_id,player_id,status,start_at,end_at,created_at,updated_at,joined_at) VALUES($1,$2,$3,'JOINED',$4,$5,$6,$6,$6)`, pid, m.ID, host, m.StartAt, m.EndAt, now)
		if e != nil {
			return Match{}, e
		}
		m.Occupied = 1
	}
	if m.Occupied >= m.Capacity {
		m.Status = StatusFull
	}
	_, e = tx.Exec(c, `UPDATE matches.matches SET status=$2,updated_at=$3 WHERE id=$1`, mid, m.Status, now)
	if e != nil {
		return Match{}, e
	}
	if e = tx.Commit(c); e != nil {
		return Match{}, e
	}
	return m, nil
}

// PublicDetail returns a match in any status; a DRAFT is visible only to its host.
func (r *PostgresRepository) PublicDetail(c context.Context, viewerID, id string) (Match, error) {
	m, e := r.get(c, r.pool, id, false, false)
	if e != nil {
		return Match{}, e
	}
	if m.Status == StatusDraft && (viewerID == "" || m.HostID != viewerID) {
		return Match{}, ErrNotFound
	}
	return m, nil
}
func (r *PostgresRepository) Participation(c context.Context, pid string) (Participation, error) {
	var p Participation
	e := scanPart(r.pool.QueryRow(c, `SELECT id,match_id,player_id,status,decision_reason,created_at,updated_at FROM matches.participations WHERE id=$1`, pid), &p)
	if errors.Is(e, pgx.ErrNoRows) {
		return Participation{}, ErrNotFound
	}
	return p, e
}
func (r *PostgresRepository) PublicList(c context.Context, f Filters) (Page, error) {
	args := []any{f.Limit + 1}
	q := `SELECT ` + matchColumns + ` FROM matches.matches m WHERE m.status IN('OPEN','FULL') AND m.start_at > now()`
	n := 2
	if f.From != nil {
		q += fmt.Sprintf(" AND m.start_at >= $%d", n)
		args = append(args, f.From.UTC())
		n++
	}
	if f.To != nil {
		q += fmt.Sprintf(" AND m.start_at < $%d", n)
		args = append(args, f.To.UTC())
		n++
	}
	if f.MinLevel != nil {
		q += fmt.Sprintf(" AND m.max_level >= $%d", n)
		args = append(args, *f.MinLevel)
		n++
	}
	if f.MaxLevel != nil {
		q += fmt.Sprintf(" AND m.min_level <= $%d", n)
		args = append(args, *f.MaxLevel)
		n++
	}
	if f.Area != "" {
		q += fmt.Sprintf(" AND m.venue_area=$%d", n)
		args = append(args, f.Area)
		n++
	}
	if f.Format != "" {
		q += fmt.Sprintf(" AND m.format=$%d", n)
		args = append(args, f.Format)
		n++
	}
	if f.MaxCostMinor != nil {
		q += fmt.Sprintf(" AND m.fee_minor <= $%d", n)
		args = append(args, *f.MaxCostMinor)
		n++
	}
	if f.Cursor != "" {
		at, cursorID, e := cursor.Decode(f.Cursor)
		if e != nil {
			return Page{}, fmt.Errorf("%w: cursor", ErrInvalid)
		}
		q += fmt.Sprintf(" AND (m.start_at, m.id::text) > ($%d, $%d)", n, n+1)
		args = append(args, at, cursorID)
	}
	q += ` ORDER BY m.start_at, m.id::text LIMIT $1`
	rows, e := r.pool.Query(c, q, args...)
	if e != nil {
		return Page{}, fmt.Errorf("listing public matches: %w", e)
	}
	defer rows.Close()
	var out Page
	for rows.Next() {
		var m Match
		if e = scanMatch(rows, &m); e != nil {
			return Page{}, fmt.Errorf("scanning public match: %w", e)
		}
		out.Matches = append(out.Matches, m)
	}
	if e = rows.Err(); e != nil {
		return Page{}, fmt.Errorf("listing public matches: %w", e)
	}
	if len(out.Matches) > f.Limit {
		out.Matches = out.Matches[:f.Limit]
		last := out.Matches[f.Limit-1]
		out.NextCursor = cursor.Encode(last.StartAt, last.ID)
	}
	return out, nil
}
func (r *PostgresRepository) Join(c context.Context, player, mid, key string, now time.Time) (Participation, error) {
	tx, e := r.pool.Begin(c)
	if e != nil {
		return Participation{}, e
	}
	defer tx.Rollback(context.Background())
	if e = lockIdempotency(c, tx, player, "join", key); e != nil {
		return Participation{}, e
	}
	if p, x := r.idempotent(c, tx, player, "join", key, mid); x == nil {
		return p, nil
	} else if !errors.Is(x, pgx.ErrNoRows) {
		return Participation{}, x
	}
	m, e := r.get(c, tx, mid, true, true)
	if e != nil {
		return Participation{}, e
	}
	if m.Status != StatusOpen && m.Status != StatusFull || !m.StartAt.After(now) {
		return Participation{}, ErrNotOpen
	}
	if m.Status == StatusFull {
		return Participation{}, ErrFull
	}
	var existing Participation
	e = scanPart(tx.QueryRow(c, `SELECT id,match_id,player_id,status,decision_reason,created_at,updated_at FROM matches.participations WHERE match_id=$1 AND player_id=$2 AND status IN('REQUESTED','JOINED','CHECKED_IN')`, mid, player), &existing)
	if e == nil {
		return Participation{}, ErrAlreadyParticipating
	}
	if !errors.Is(e, pgx.ErrNoRows) {
		return Participation{}, e
	}
	if e = checkRequestLimit(c, tx, player, now); e != nil {
		return Participation{}, e
	}
	status := ParticipationRequested
	if m.JoinMode == JoinInstant {
		status = ParticipationJoined
		if e = r.reserve(c, tx, player, m); e != nil {
			return Participation{}, e
		}
	}
	pid, _ := id.New()
	p := Participation{ID: pid, MatchID: mid, PlayerID: player, Status: status, CreatedAt: now, UpdatedAt: now}
	_, e = tx.Exec(c, `INSERT INTO matches.participations(id,match_id,player_id,status,start_at,end_at,created_at,updated_at,joined_at) VALUES($1,$2,$3,$4,$5,$6,$7,$7,CASE WHEN $4='JOINED' THEN $7::timestamptz END)`, pid, mid, player, status, m.StartAt, m.EndAt, now)
	if e != nil {
		return Participation{}, mapConflict(e)
	}
	if status == ParticipationJoined {
		if e = r.refresh(c, tx, mid, m.Capacity); e != nil {
			return Participation{}, e
		}
		if e = enqueueJoined(c, tx, p, m, now); e != nil {
			return Participation{}, e
		}
	}
	if status == ParticipationRequested {
		if e = enqueueRequested(c, tx, p, m, now); e != nil {
			return Participation{}, e
		}
	}
	_, e = tx.Exec(c, `INSERT INTO matches.idempotency(actor_id,action,idempotency_key,fingerprint,participation_id,created_at) VALUES($1,'join',$2,$3,$4,$5)`, player, key, mid, pid, now)
	if e != nil {
		return Participation{}, e
	}
	if e = tx.Commit(c); e != nil {
		return Participation{}, e
	}
	return p, nil
}
func (r *PostgresRepository) Decide(c context.Context, host, mid, pid, key string, target ParticipationStatus, reason string, now time.Time) (Participation, error) {
	if key == "" {
		return Participation{}, ErrInvalid
	}
	tx, e := r.pool.Begin(c)
	if e != nil {
		return Participation{}, e
	}
	defer tx.Rollback(context.Background())
	action := "decide:" + string(target)
	fingerprint := mid + ":" + pid
	if e = lockIdempotency(c, tx, host, action, key); e != nil {
		return Participation{}, e
	}
	if p, x := r.idempotent(c, tx, host, action, key, fingerprint); x == nil {
		return p, nil
	} else if !errors.Is(x, pgx.ErrNoRows) {
		return Participation{}, x
	}
	m, e := r.get(c, tx, mid, false, true)
	if e != nil {
		return Participation{}, e
	}
	if m.HostID != host {
		return Participation{}, ErrForbidden
	}
	var p Participation
	e = scanPart(tx.QueryRow(c, `SELECT id,match_id,player_id,status,decision_reason,created_at,updated_at FROM matches.participations WHERE id=$1 AND match_id=$2 FOR UPDATE`, pid, mid), &p)
	if errors.Is(e, pgx.ErrNoRows) {
		return Participation{}, ErrNotFound
	}
	if e != nil {
		return Participation{}, e
	}
	if target == ParticipationJoined {
		if (m.Status != StatusOpen && m.Status != StatusFull) || !m.StartAt.After(now) {
			return Participation{}, ErrNotOpen
		}
		if p.Status != ParticipationRequested {
			return Participation{}, ErrInvalid
		}
		if e = r.reserve(c, tx, p.PlayerID, m); e != nil {
			return Participation{}, e
		}
	} else if target == ParticipationRejected && p.Status != ParticipationRequested {
		return Participation{}, ErrInvalid
	} else if target == ParticipationRemoved && p.Status != ParticipationJoined {
		return Participation{}, ErrInvalid
	}
	p.Status = target
	p.DecisionReason = reason
	p.UpdatedAt = now
	_, e = tx.Exec(c, `UPDATE matches.participations SET status=$2,decision_reason=$3,updated_at=$4,joined_at=CASE WHEN $2='JOINED' THEN $4::timestamptz ELSE joined_at END WHERE id=$1`, pid, target, reason, now)
	if e != nil {
		return Participation{}, e
	}
	if target == ParticipationJoined {
		if e = enqueueJoined(c, tx, p, m, now); e != nil {
			return Participation{}, e
		}
	}
	if target == ParticipationRemoved {
		if e = enqueueCancellation(c, tx, m, p, host, "HOST_REMOVAL", reason, now); e != nil {
			return Participation{}, e
		}
	}
	if e = r.refresh(c, tx, mid, m.Capacity); e != nil {
		return Participation{}, e
	}
	_, e = tx.Exec(c, `INSERT INTO matches.idempotency(actor_id,action,idempotency_key,fingerprint,participation_id,created_at) VALUES($1,$2,$3,$4,$5,$6)`, host, action, key, fingerprint, pid, now)
	if e != nil {
		return Participation{}, e
	}
	if e = tx.Commit(c); e != nil {
		return Participation{}, e
	}
	return p, nil
}

func enqueueCancellation(ctx context.Context, tx pgx.Tx, m Match, p Participation, actor, cause, reason string, now time.Time) error {
	eventID, err := id.New()
	if err != nil {
		return err
	}
	event := CancellationEvent{EventID: eventID, MatchID: m.ID, ParticipationID: p.ID, PlayerID: p.PlayerID, HostID: m.HostID, Cause: cause, Reason: reason, PolicyVersion: m.CancellationPolicyVersion, OccurredAt: now}
	if _, err = outbox.Enqueue(ctx, tx, "matches.cancelled", "matches-cancelled:"+eventID, event, now); err != nil {
		return err
	}
	auditID, err := id.New()
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `INSERT INTO matches.cancellation_audit(id,match_id,participation_id,actor_id,cause,reason,policy_version,occurred_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, auditID, m.ID, p.ID, actor, cause, reason, m.CancellationPolicyVersion, now)
	return err
}

func enqueueJoined(ctx context.Context, tx pgx.Tx, p Participation, m Match, now time.Time) error {
	_, err := outbox.Enqueue(ctx, tx, "matches.joined", "matches-joined:"+p.ID, map[string]any{"eventId": "matches-joined:" + p.ID, "recipientId": p.PlayerID, "hostId": m.HostID, "matchId": m.ID, "participationId": p.ID, "startAt": m.StartAt, "occurredAt": now}, now)
	return err
}

// enqueueRequested tells the Host that someone is waiting for an answer.
func enqueueRequested(ctx context.Context, tx pgx.Tx, p Participation, m Match, now time.Time) error {
	eventID := "matches-requested:" + p.ID
	_, err := outbox.Enqueue(ctx, tx, "matches.requested", eventID, map[string]any{"eventId": eventID, "recipientId": m.HostID, "matchId": m.ID, "participationId": p.ID, "occurredAt": now}, now)
	return err
}

func (r *PostgresRepository) CancelParticipation(ctx context.Context, player, participationID, key, reason string, now time.Time) (Participation, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return Participation{}, err
	}
	defer tx.Rollback(context.Background())
	const action = "cancel-participation"
	if err = lockIdempotency(ctx, tx, player, action, key); err != nil {
		return Participation{}, err
	}
	var storedFingerprint, resourceID string
	err = tx.QueryRow(ctx, `SELECT fingerprint,resource_id FROM matches.command_results WHERE actor_id=$1 AND action=$2 AND idempotency_key=$3`, player, action, key).Scan(&storedFingerprint, &resourceID)
	if err == nil {
		if storedFingerprint != participationID {
			return Participation{}, ErrIdempotencyConflict
		}
		var p Participation
		if err = scanPart(tx.QueryRow(ctx, `SELECT id,match_id,player_id,status,decision_reason,created_at,updated_at FROM matches.participations WHERE id=$1`, resourceID), &p); err != nil {
			return Participation{}, err
		}
		return p, tx.Commit(ctx)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return Participation{}, err
	}
	var p Participation
	if err = tx.QueryRow(ctx, `SELECT match_id FROM matches.participations WHERE id=$1`, participationID).Scan(&p.MatchID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Participation{}, ErrNotFound
		}
		return Participation{}, err
	}
	m, err := r.get(ctx, tx, p.MatchID, false, true)
	if err != nil {
		return Participation{}, err
	}
	if !m.StartAt.After(now) {
		return Participation{}, ErrNotOpen
	}
	if err = scanPart(tx.QueryRow(ctx, `SELECT id,match_id,player_id,status,decision_reason,created_at,updated_at FROM matches.participations WHERE id=$1 FOR UPDATE`, participationID), &p); err != nil {
		return Participation{}, err
	}
	if p.PlayerID != player {
		return Participation{}, ErrForbidden
	}
	if p.Status != ParticipationRequested && p.Status != ParticipationJoined {
		return Participation{}, ErrInvalid
	}
	previous := p.Status
	p.Status = ParticipationCancelled
	p.DecisionReason = reason
	p.UpdatedAt = now
	if _, err = tx.Exec(ctx, `UPDATE matches.participations SET status='CANCELLED',decision_reason=$2,updated_at=$3 WHERE id=$1`, p.ID, reason, now); err != nil {
		return Participation{}, err
	}
	if previous == ParticipationJoined {
		if err = enqueueCancellation(ctx, tx, m, p, player, "PLAYER_WITHDRAWAL", reason, now); err != nil {
			return Participation{}, err
		}
	}
	if previous == ParticipationJoined && now.After(m.StartAt.Add(-6*time.Hour)) {
		value := 0.5
		eventID, _ := id.New()
		event := TrustSignalEvent{EventID: eventID, AccountID: p.PlayerID, SourceType: "LATE_CANCEL", SourceID: p.ID, SourceRevision: 1, MatchID: p.MatchID, ReliabilityValue: &value, OccurredAt: now}
		if _, err = outbox.Enqueue(ctx, tx, "matches.trust-signal", "late-cancel:"+p.ID+":1", event, now); err != nil {
			return Participation{}, err
		}
	}
	if err = r.refresh(ctx, tx, m.ID, m.Capacity); err != nil {
		return Participation{}, err
	}
	_, err = tx.Exec(ctx, `INSERT INTO matches.command_results(actor_id,action,idempotency_key,fingerprint,resource_type,resource_id,created_at) VALUES($1,$2,$3,$4,'participation',$5,$6)`, player, action, key, participationID, participationID, now)
	if err != nil {
		return Participation{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return Participation{}, err
	}
	return p, nil
}

func (r *PostgresRepository) CancelMatch(ctx context.Context, host, matchID, key, reason string, now time.Time) (Match, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return Match{}, err
	}
	defer tx.Rollback(context.Background())
	const action = "cancel-match"
	if err = lockIdempotency(ctx, tx, host, action, key); err != nil {
		return Match{}, err
	}
	var storedFingerprint, resourceID string
	err = tx.QueryRow(ctx, `SELECT fingerprint,resource_id FROM matches.command_results WHERE actor_id=$1 AND action=$2 AND idempotency_key=$3`, host, action, key).Scan(&storedFingerprint, &resourceID)
	if err == nil {
		if storedFingerprint != matchID {
			return Match{}, ErrIdempotencyConflict
		}
		m, getErr := r.get(ctx, tx, resourceID, false, false)
		if getErr != nil {
			return Match{}, getErr
		}
		return m, tx.Commit(ctx)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return Match{}, err
	}
	m, err := r.get(ctx, tx, matchID, false, true)
	if err != nil {
		return Match{}, err
	}
	if m.HostID != host || (m.Status != StatusDraft && m.Status != StatusOpen && m.Status != StatusFull) {
		return Match{}, ErrForbidden
	}
	if m.Status != StatusDraft && !m.StartAt.After(now) {
		return Match{}, ErrNotOpen
	}
	rows, err := tx.Query(ctx, `SELECT id,match_id,player_id,status,decision_reason,created_at,updated_at FROM matches.participations WHERE match_id=$1 AND status IN('REQUESTED','JOINED','CHECKED_IN') FOR UPDATE`, matchID)
	if err != nil {
		return Match{}, err
	}
	var participants []Participation
	for rows.Next() {
		var p Participation
		if err = rows.Scan(&p.ID, &p.MatchID, &p.PlayerID, &p.Status, &p.DecisionReason, &p.CreatedAt, &p.UpdatedAt); err != nil {
			rows.Close()
			return Match{}, err
		}
		participants = append(participants, p)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		return Match{}, err
	}
	rows.Close()
	if _, err = tx.Exec(ctx, `UPDATE matches.participations SET status='CANCELLED',decision_reason=$2,updated_at=$3 WHERE match_id=$1 AND status IN('REQUESTED','JOINED','CHECKED_IN')`, matchID, reason, now); err != nil {
		return Match{}, err
	}
	for _, p := range participants {
		// A pending request ends with the match too, so its player is told as well.
		if err = enqueueCancellation(ctx, tx, m, p, host, "HOST_MATCH_CANCELLATION", reason, now); err != nil {
			return Match{}, err
		}
	}
	m.Status = StatusCancelled
	m.UpdatedAt = now
	if _, err = tx.Exec(ctx, `UPDATE matches.matches SET status='CANCELLED',cancelled_at=$2,cancelled_by=$3,cancellation_reason=$4,updated_at=$2 WHERE id=$1`, matchID, now, host, reason); err != nil {
		return Match{}, err
	}
	_, err = tx.Exec(ctx, `INSERT INTO matches.command_results(actor_id,action,idempotency_key,fingerprint,resource_type,resource_id,created_at) VALUES($1,$2,$3,$4,'match',$5,$6)`, host, action, key, matchID, matchID, now)
	if err != nil {
		return Match{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return Match{}, err
	}
	return m, nil
}

func (r *PostgresRepository) UpdatePublished(ctx context.Context, host, matchID, key, description string, capacity int, contact *string, now time.Time) (Match, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return Match{}, err
	}
	defer tx.Rollback(context.Background())
	const action = "update-published"
	if err = lockIdempotency(ctx, tx, host, action, key); err != nil {
		return Match{}, err
	}
	fingerprint := updateFingerprint(matchID, capacity, description, contact)
	var storedFingerprint, resourceID string
	err = tx.QueryRow(ctx, `SELECT fingerprint,resource_id FROM matches.command_results WHERE actor_id=$1 AND action=$2 AND idempotency_key=$3`, host, action, key).Scan(&storedFingerprint, &resourceID)
	if err == nil {
		if storedFingerprint != fingerprint {
			return Match{}, ErrIdempotencyConflict
		}
		m, getErr := r.get(ctx, tx, resourceID, false, false)
		if getErr != nil {
			return Match{}, getErr
		}
		return m, tx.Commit(ctx)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return Match{}, err
	}
	m, err := r.get(ctx, tx, matchID, false, true)
	if err != nil {
		return Match{}, err
	}
	if m.HostID != host || (m.Status != StatusOpen && m.Status != StatusFull) {
		return Match{}, ErrForbidden
	}
	var occupied int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM matches.participations WHERE match_id=$1 AND `+takesPlace, matchID).Scan(&occupied); err != nil {
		return Match{}, err
	}
	if capacity < occupied {
		return Match{}, ErrCapacityBelowOccupied
	}
	m.Description, m.Capacity, m.UpdatedAt = description, capacity, now
	if _, err = tx.Exec(ctx, `UPDATE matches.matches SET description=$2,capacity=$3,updated_at=$4,host_contact=coalesce($5,host_contact) WHERE id=$1`, matchID, description, capacity, now, contact); err != nil {
		return Match{}, err
	}
	if err = r.refresh(ctx, tx, matchID, capacity); err != nil {
		return Match{}, err
	}
	if capacity <= occupied {
		m.Status = StatusFull
	} else {
		m.Status = StatusOpen
	}
	if _, err = tx.Exec(ctx, `INSERT INTO matches.command_results(actor_id,action,idempotency_key,fingerprint,resource_type,resource_id,created_at) VALUES($1,$2,$3,$4,'match',$5,$6)`, host, action, key, fingerprint, matchID, now); err != nil {
		return Match{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return Match{}, err
	}
	return m, nil
}

func lockIdempotency(ctx context.Context, tx pgx.Tx, actor, action, key string) error {
	_, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1,hashtextextended($2,hashtextextended($3,0))))`, actor, action, key)
	return err
}

// takesPlace is the one rule for who occupies a seat and their own time slot.
// Check-in opens before the start, so a checked-in player still counts.
const takesPlace = `status IN('JOINED','CHECKED_IN')`

// reserve locks the player's schedule and checks it and the seats left.
func (r *PostgresRepository) reserve(c context.Context, tx pgx.Tx, player string, m Match) error {
	if _, e := tx.Exec(c, `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, player); e != nil {
		return e
	}
	var conflict bool
	e := tx.QueryRow(c, `SELECT EXISTS(SELECT 1 FROM matches.participations WHERE player_id=$1 AND start_at < $3 AND end_at > $2 AND `+takesPlace+`)`, player, m.StartAt, m.EndAt).Scan(&conflict)
	if e != nil {
		return e
	}
	if conflict {
		return ErrScheduleConflict
	}
	var occupied int
	if e = tx.QueryRow(c, `SELECT count(*) FROM matches.participations WHERE match_id=$1 AND `+takesPlace, m.ID).Scan(&occupied); e != nil {
		return e
	}
	if occupied >= m.Capacity {
		return ErrFull
	}
	return nil
}
func (r *PostgresRepository) refresh(c context.Context, tx pgx.Tx, mid string, cap int) error {
	var n int
	if e := tx.QueryRow(c, `SELECT count(*) FROM matches.participations WHERE match_id=$1 AND `+takesPlace, mid).Scan(&n); e != nil {
		return e
	}
	s := StatusOpen
	if n >= cap {
		s = StatusFull
	}
	_, e := tx.Exec(c, `UPDATE matches.matches SET status=$2 WHERE id=$1 AND status IN('OPEN','FULL')`, mid, s)
	return e
}

type rowQuerier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

const matchColumns = `m.id,m.host_id,m.title,m.description,m.venue_id,m.venue_name,m.venue_address,m.venue_area,m.venue_time_zone,m.court,m.start_at,m.end_at,m.format,m.style,m.rules,m.min_level,m.max_level,m.capacity,m.fee_minor,m.currency,m.join_mode,m.host_plays,m.court_attested,m.court_attested_at,m.status,m.created_at,m.updated_at,m.cancellation_policy_version,(SELECT count(*) FROM matches.participations p WHERE p.match_id=m.id AND p.` + takesPlace + `)`

func scanMatch(row pgx.Row, m *Match) error {
	return row.Scan(&m.ID, &m.HostID, &m.Title, &m.Description, &m.Venue.ID, &m.Venue.Name, &m.Venue.Address, &m.Venue.Area, &m.Venue.TimeZone, &m.Venue.Court, &m.StartAt, &m.EndAt, &m.Format, &m.Style, &m.Rules, &m.MinLevel, &m.MaxLevel, &m.Capacity, &m.FeeMinor, &m.Currency, &m.JoinMode, &m.HostPlays, &m.CourtAttested, &m.CourtAttestedAt, &m.Status, &m.CreatedAt, &m.UpdatedAt, &m.CancellationPolicyVersion, &m.Occupied)
}

func (r *PostgresRepository) get(c context.Context, q rowQuerier, mid string, public, lock bool) (Match, error) {
	sql := `SELECT ` + matchColumns + ` FROM matches.matches m WHERE m.id=$1`
	if public {
		sql += ` AND m.status<>'DRAFT'`
	}
	if lock {
		sql += ` FOR UPDATE OF m`
	}
	var m Match
	e := scanMatch(q.QueryRow(c, sql, mid), &m)
	if errors.Is(e, pgx.ErrNoRows) {
		return Match{}, ErrNotFound
	}
	return m, e
}
func (r *PostgresRepository) idempotent(c context.Context, tx pgx.Tx, a, action, key, fingerprint string) (Participation, error) {
	var p Participation
	var stored string
	e := tx.QueryRow(c, `SELECT fingerprint FROM matches.idempotency WHERE actor_id=$1 AND action=$2 AND idempotency_key=$3`, a, action, key).Scan(&stored)
	if e != nil {
		return Participation{}, e
	}
	if stored != fingerprint {
		return Participation{}, ErrIdempotencyConflict
	}
	e = scanPart(tx.QueryRow(c, `SELECT p.id,p.match_id,p.player_id,p.status,p.decision_reason,p.created_at,p.updated_at FROM matches.idempotency i JOIN matches.participations p ON p.id=i.participation_id WHERE i.actor_id=$1 AND i.action=$2 AND i.idempotency_key=$3`, a, action, key), &p)
	return p, e
}
func scanPart(row pgx.Row, p *Participation) error {
	return row.Scan(&p.ID, &p.MatchID, &p.PlayerID, &p.Status, &p.DecisionReason, &p.CreatedAt, &p.UpdatedAt)
}
func mapConflict(e error) error {
	var pe *pgconn.PgError
	if errors.As(e, &pe) && pe.Code == "23505" {
		return ErrAlreadyParticipating
	}
	return e
}
