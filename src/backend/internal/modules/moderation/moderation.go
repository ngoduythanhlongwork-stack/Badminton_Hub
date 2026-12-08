package moderation

import (
	"badmintonhub/internal/platform/clock"
	"badmintonhub/internal/platform/cursor"
	"badmintonhub/internal/platform/id"
	"context"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"strings"
	"time"
)

var (
	ErrInvalid   = errors.New("invalid moderation command")
	ErrForbidden = errors.New("moderation action forbidden")
	ErrNotFound  = errors.New("moderation case not found")
	ErrConflict  = errors.New("moderation conflict")
)

type Case struct {
	ID            string    `json:"id"`
	SubjectType   string    `json:"subjectType"`
	SubjectID     string    `json:"subjectId"`
	ReporterID    string    `json:"reporterId"`
	TargetActorID string    `json:"targetActorId,omitempty"`
	Reason        string    `json:"reason"`
	Description   string    `json:"description"`
	EvidenceRef   string    `json:"evidenceRef,omitempty"`
	Status        string    `json:"status"`
	LinkedCaseID  string    `json:"linkedCaseId,omitempty"`
	AssigneeID    string    `json:"assigneeId,omitempty"`
	Decision      string    `json:"decision,omitempty"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
}
type Service struct {
	pool  *pgxpool.Pool
	clock clock.Clock
}

func NewService(pool *pgxpool.Pool, c clock.Clock) (*Service, error) {
	if pool == nil {
		return nil, ErrInvalid
	}
	if c == nil {
		c = clock.System{}
	}
	return &Service{pool: pool, clock: c}, nil
}
func (s *Service) Block(ctx context.Context, actor, target string) error {
	if actor == "" || target == "" || actor == target {
		return ErrInvalid
	}
	now := s.clock.Now().UTC()
	_, e := s.pool.Exec(ctx, `INSERT INTO moderation.blocks(blocker_id,blocked_id,active,created_at,updated_at) VALUES($1,$2,true,$3,$3) ON CONFLICT(blocker_id,blocked_id) DO UPDATE SET active=true,updated_at=$3`, actor, target, now)
	return e
}
func (s *Service) Unblock(ctx context.Context, actor, target string) error {
	tag, e := s.pool.Exec(ctx, `UPDATE moderation.blocks SET active=false,updated_at=$3 WHERE blocker_id=$1 AND blocked_id=$2`, actor, target, s.clock.Now().UTC())
	if e == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return e
}

// Block is one active block placed by an account.
type Block struct {
	AccountID string
	CreatedAt time.Time
}

// Blocks lists the accounts the actor currently blocks, newest first.
func (s *Service) Blocks(ctx context.Context, actor string) ([]Block, error) {
	if actor == "" {
		return nil, ErrInvalid
	}
	rows, e := s.pool.Query(ctx, `SELECT blocked_id::text,created_at FROM moderation.blocks WHERE blocker_id=$1 AND active ORDER BY created_at DESC,blocked_id`, actor)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	blocks := []Block{}
	for rows.Next() {
		var b Block
		if e = rows.Scan(&b.AccountID, &b.CreatedAt); e != nil {
			return nil, e
		}
		blocks = append(blocks, b)
	}
	return blocks, rows.Err()
}

func (s *Service) Blocked(ctx context.Context, a, b string) (bool, error) {
	var blocked bool
	e := s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM moderation.blocks WHERE active AND ((blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)))`, a, b).Scan(&blocked)
	return blocked, e
}

// BlockedAny reports which of others have an active block with actor in either
// direction, using a single query.
func (s *Service) BlockedAny(ctx context.Context, actor string, others []string) (map[string]bool, error) {
	blocked := map[string]bool{}
	if len(others) == 0 {
		return blocked, nil
	}
	rows, e := s.pool.Query(ctx, `SELECT DISTINCT CASE WHEN blocker_id=$1 THEN blocked_id ELSE blocker_id END FROM moderation.blocks WHERE active AND ((blocker_id=$1 AND blocked_id = ANY($2)) OR (blocked_id=$1 AND blocker_id = ANY($2)))`, actor, others)
	if e != nil {
		return nil, fmt.Errorf("checking blocks: %w", e)
	}
	defer rows.Close()
	for rows.Next() {
		var other string
		if e = rows.Scan(&other); e != nil {
			return nil, fmt.Errorf("scanning block: %w", e)
		}
		blocked[other] = true
	}
	if e = rows.Err(); e != nil {
		return nil, fmt.Errorf("checking blocks: %w", e)
	}
	return blocked, nil
}

// ReportRequest carries only the fields a reporter may set; every other case
// field (status, assignee, linked case, decision) is owned by the server.
type ReportRequest struct {
	ReporterID, SubjectType, SubjectID, TargetActorID, Reason, Description, EvidenceRef string
}

func (s *Service) Report(ctx context.Context, req ReportRequest) (Case, error) {
	c := Case{ReporterID: req.ReporterID, SubjectType: req.SubjectType, SubjectID: req.SubjectID, TargetActorID: req.TargetActorID, Reason: req.Reason, Description: req.Description, EvidenceRef: req.EvidenceRef}
	c.SubjectType = strings.ToUpper(strings.TrimSpace(c.SubjectType))
	c.Reason = strings.ToUpper(strings.TrimSpace(c.Reason))
	c.Description = strings.TrimSpace(c.Description)
	if c.ReporterID == "" || c.SubjectID == "" || c.Description == "" || !validUUID(c.SubjectID) || (c.TargetActorID != "" && !validUUID(c.TargetActorID)) || !oneOf(c.SubjectType, "USER", "MATCH", "MESSAGE", "PAYMENT", "ATTENDANCE", "REVIEW") || !oneOf(c.Reason, "SPAM", "FRAUD", "HARASSMENT", "FAKE_SKILL", "NO_SHOW", "OTHER") {
		return Case{}, ErrInvalid
	}
	c.ID, _ = id.New()
	c.Status = "SUBMITTED"
	c.CreatedAt = s.clock.Now().UTC()
	c.UpdatedAt = c.CreatedAt
	_ = s.pool.QueryRow(ctx, `SELECT id::text FROM moderation.cases WHERE subject_type=$1 AND subject_id=$2 AND status NOT IN('RESOLVED') ORDER BY created_at LIMIT 1`, c.SubjectType, c.SubjectID).Scan(&c.LinkedCaseID)
	_, e := s.pool.Exec(ctx, `INSERT INTO moderation.cases(id,subject_type,subject_id,reporter_id,target_actor_id,reason,description,evidence_ref,status,linked_case_id,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)`, c.ID, c.SubjectType, c.SubjectID, c.ReporterID, null(c.TargetActorID), c.Reason, c.Description, null(c.EvidenceRef), c.Status, null(c.LinkedCaseID), c.CreatedAt)
	return c, e
}

func (s *Service) AuthorizeOwnerAction(ctx context.Context, caseID, admin, subjectType, subjectID string) error {
	c, e := caseByID(ctx, s.pool, caseID, false)
	if e != nil {
		return e
	}
	if c.AssigneeID != admin || c.Status != "DECIDED" || c.SubjectType != subjectType || c.SubjectID != subjectID {
		return ErrForbidden
	}
	return nil
}
func (s *Service) ResolveOwnerAction(ctx context.Context, caseID, admin, result string) error {
	tx, e := s.pool.Begin(ctx)
	if e != nil {
		return e
	}
	defer tx.Rollback(context.Background())
	c, e := caseByID(ctx, tx, caseID, true)
	if e != nil {
		return e
	}
	if c.AssigneeID != admin || c.Status != "DECIDED" {
		return ErrForbidden
	}
	before := c.Status
	c.Status = "RESOLVED"
	c.UpdatedAt = s.clock.Now().UTC()
	if _, e = tx.Exec(ctx, `UPDATE moderation.cases SET status='RESOLVED',resolved_at=$2,updated_at=$2 WHERE id=$1`, caseID, c.UpdatedAt); e != nil {
		return e
	}
	if e = audit(ctx, tx, c, admin, "OWNER_ACTION", before, c.Status, result); e != nil {
		return e
	}
	return tx.Commit(ctx)
}
func (s *Service) Assign(ctx context.Context, caseID, admin string) (Case, error) {
	tx, e := s.pool.Begin(ctx)
	if e != nil {
		return Case{}, e
	}
	defer tx.Rollback(context.Background())
	c, e := caseByID(ctx, tx, caseID, true)
	if e != nil {
		return Case{}, e
	}
	if admin == c.ReporterID || admin == c.TargetActorID {
		return Case{}, ErrConflict
	}
	if c.Status == "IN_REVIEW" && c.AssigneeID == admin {
		return c, nil
	}
	if c.Status != "SUBMITTED" && c.Status != "REOPENED" {
		return Case{}, ErrConflict
	}
	before := c.Status
	c.Status = "IN_REVIEW"
	c.AssigneeID = admin
	c.UpdatedAt = s.clock.Now().UTC()
	if _, e = tx.Exec(ctx, `UPDATE moderation.cases SET assignee_id=$2,status=$3,updated_at=$4 WHERE id=$1`, caseID, admin, c.Status, c.UpdatedAt); e != nil {
		return Case{}, e
	}
	if e = audit(ctx, tx, c, admin, "ASSIGN", before, c.Status, "case assigned"); e != nil {
		return Case{}, e
	}
	e = tx.Commit(ctx)
	return c, e
}
func (s *Service) Decide(ctx context.Context, caseID, admin, decision string, resolved bool) (Case, error) {
	tx, e := s.pool.Begin(ctx)
	if e != nil {
		return Case{}, e
	}
	defer tx.Rollback(context.Background())
	c, e := caseByID(ctx, tx, caseID, true)
	if e != nil {
		return Case{}, e
	}
	if c.Status != "IN_REVIEW" {
		return Case{}, ErrConflict
	}
	if c.AssigneeID != admin || admin == c.ReporterID || admin == c.TargetActorID {
		return Case{}, ErrForbidden
	}
	decision = strings.TrimSpace(decision)
	if decision == "" {
		return Case{}, ErrInvalid
	}
	before := c.Status
	c.Decision = decision
	if resolved {
		c.Status = "RESOLVED"
	} else {
		c.Status = "DECIDED"
	}
	c.UpdatedAt = s.clock.Now().UTC()
	if resolved {
		_, e = tx.Exec(ctx, `UPDATE moderation.cases SET status='RESOLVED',decision=$2,updated_at=$3,resolved_at=$3 WHERE id=$1`, caseID, decision, c.UpdatedAt)
	} else {
		_, e = tx.Exec(ctx, `UPDATE moderation.cases SET status='DECIDED',decision=$2,updated_at=$3,resolved_at=NULL WHERE id=$1`, caseID, decision, c.UpdatedAt)
	}
	if e != nil {
		return Case{}, e
	}
	if e = audit(ctx, tx, c, admin, "DECIDE", before, c.Status, decision); e != nil {
		return Case{}, e
	}
	if e = enqueueCaseDecided(ctx, tx, c); e != nil {
		return Case{}, e
	}
	e = tx.Commit(ctx)
	return c, e
}

func (s *Service) Appeal(ctx context.Context, caseID, actor, reason string) (Case, error) {
	reason = strings.TrimSpace(reason)
	if caseID == "" || actor == "" || reason == "" {
		return Case{}, ErrInvalid
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Case{}, err
	}
	defer tx.Rollback(context.Background())
	c, err := caseByID(ctx, tx, caseID, true)
	if err != nil {
		return Case{}, err
	}
	now := s.clock.Now().UTC()
	if actor != c.ReporterID && actor != c.TargetActorID {
		return Case{}, ErrForbidden
	}
	var appealed bool
	if err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM moderation.case_appeals WHERE case_id=$1)`, caseID).Scan(&appealed); err != nil {
		return Case{}, err
	}
	if appealed {
		return Case{}, ErrConflict
	}
	if c.Status != "DECIDED" && c.Status != "RESOLVED" {
		return Case{}, ErrForbidden
	}
	if now.After(c.UpdatedAt.Add(AppealWindow)) {
		return Case{}, ErrConflict
	}
	appealID, _ := id.New()
	if _, err = tx.Exec(ctx, `INSERT INTO moderation.case_appeals(id,case_id,appellant_id,reason,created_at) VALUES($1,$2,$3,$4,$5)`, appealID, caseID, actor, reason, now); err != nil {
		var pgErr interface{ SQLState() string }
		if errors.As(err, &pgErr) && pgErr.SQLState() == "23505" {
			return Case{}, ErrConflict
		}
		return Case{}, err
	}
	before := c.Status
	c.Status = "REOPENED"
	c.UpdatedAt = now
	if _, err = tx.Exec(ctx, `UPDATE moderation.cases SET status='REOPENED',assignee_id=NULL,resolved_at=NULL,updated_at=$2 WHERE id=$1`, caseID, now); err != nil {
		return Case{}, err
	}
	if err = audit(ctx, tx, c, actor, "APPEAL", before, c.Status, reason); err != nil {
		return Case{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return Case{}, err
	}
	c.AssigneeID = ""
	return c, nil
}

type rowQuerier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func caseByID(ctx context.Context, q rowQuerier, caseID string, lock bool) (Case, error) {
	sql := `SELECT id,subject_type,subject_id,reporter_id,coalesce(target_actor_id::text,''),reason,description,coalesce(evidence_ref,''),status,coalesce(linked_case_id::text,''),coalesce(assignee_id::text,''),decision,created_at,updated_at FROM moderation.cases WHERE id=$1`
	if lock {
		sql += " FOR UPDATE"
	}
	var c Case
	e := q.QueryRow(ctx, sql, caseID).Scan(&c.ID, &c.SubjectType, &c.SubjectID, &c.ReporterID, &c.TargetActorID, &c.Reason, &c.Description, &c.EvidenceRef, &c.Status, &c.LinkedCaseID, &c.AssigneeID, &c.Decision, &c.CreatedAt, &c.UpdatedAt)
	if errors.Is(e, pgx.ErrNoRows) {
		e = ErrNotFound
	}
	return c, e
}
func audit(ctx context.Context, tx pgx.Tx, c Case, actor, action, before, after, reason string) error {
	auditID, _ := id.New()
	_, e := tx.Exec(ctx, `INSERT INTO moderation.case_audit(id,case_id,actor_id,action,before_state,after_state,reason,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, auditID, c.ID, actor, action, before, after, reason, c.UpdatedAt)
	return e
}
func oneOf(v string, values ...string) bool {
	for _, x := range values {
		if v == x {
			return true
		}
	}
	return false
}
func null(v string) any {
	if v == "" {
		return nil
	}
	return v
}

// CasePage is one keyset page of cases ordered by created_at, id.
type CasePage struct {
	Items      []Case
	NextCursor string
}

type AuditEntry struct {
	ActorID, Action, BeforeState, AfterState, Reason string
	CreatedAt                                        time.Time
}

type CaseDetail struct {
	Case  Case
	Audit []AuditEntry
}

// ListCases pages the moderation queue. An empty status returns every case;
// limit defaults to 20 and is capped at 100.
func (s *Service) ListCases(ctx context.Context, status string, limit int, pageCursor string) (CasePage, error) {
	if status != "" && !oneOf(status, "SUBMITTED", "IN_REVIEW", "DECIDED", "RESOLVED", "REOPENED") {
		return CasePage{}, ErrInvalid
	}
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}
	var after *time.Time
	var afterID string
	if pageCursor != "" {
		at, cursorID, err := cursor.Decode(pageCursor)
		if err != nil {
			return CasePage{}, ErrInvalid
		}
		after, afterID = &at, cursorID
	}
	rows, err := s.pool.Query(ctx, `SELECT id::text,subject_type,subject_id::text,reporter_id::text,coalesce(target_actor_id::text,''),reason,description,coalesce(evidence_ref,''),status,coalesce(linked_case_id::text,''),coalesce(assignee_id::text,''),decision,created_at,updated_at FROM moderation.cases WHERE ($1='' OR status=$1) AND ($2::timestamptz IS NULL OR (created_at,id::text)>($2,$3::text)) ORDER BY created_at,id LIMIT $4`, status, after, afterID, limit+1)
	if err != nil {
		return CasePage{}, err
	}
	defer rows.Close()
	items := []Case{}
	for rows.Next() {
		var c Case
		if err = rows.Scan(&c.ID, &c.SubjectType, &c.SubjectID, &c.ReporterID, &c.TargetActorID, &c.Reason, &c.Description, &c.EvidenceRef, &c.Status, &c.LinkedCaseID, &c.AssigneeID, &c.Decision, &c.CreatedAt, &c.UpdatedAt); err != nil {
			return CasePage{}, err
		}
		items = append(items, c)
	}
	if err = rows.Err(); err != nil {
		return CasePage{}, err
	}
	page := CasePage{Items: items}
	if len(items) > limit {
		page.Items = items[:limit]
		last := page.Items[limit-1]
		page.NextCursor = cursor.Encode(last.CreatedAt, last.ID)
	}
	return page, nil
}

// CaseDetail returns one case with its audit trail, oldest entry first.
func (s *Service) CaseDetail(ctx context.Context, caseID string) (CaseDetail, error) {
	if !validUUID(caseID) {
		return CaseDetail{}, ErrNotFound
	}
	c, err := caseByID(ctx, s.pool, caseID, false)
	if err != nil {
		return CaseDetail{}, err
	}
	rows, err := s.pool.Query(ctx, `SELECT actor_id::text,action,before_state,after_state,reason,created_at FROM moderation.case_audit WHERE case_id=$1 ORDER BY created_at,id`, caseID)
	if err != nil {
		return CaseDetail{}, err
	}
	defer rows.Close()
	entries := []AuditEntry{}
	for rows.Next() {
		var a AuditEntry
		if err = rows.Scan(&a.ActorID, &a.Action, &a.BeforeState, &a.AfterState, &a.Reason, &a.CreatedAt); err != nil {
			return CaseDetail{}, err
		}
		entries = append(entries, a)
	}
	if err = rows.Err(); err != nil {
		return CaseDetail{}, err
	}
	return CaseDetail{Case: c, Audit: entries}, nil
}

func validUUID(v string) bool {
	if len(v) != 36 {
		return false
	}
	for i, r := range v {
		switch {
		case i == 8 || i == 13 || i == 18 || i == 23:
			if r != '-' {
				return false
			}
		case !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F'):
			return false
		}
	}
	return true
}
