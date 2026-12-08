package moderation

import (
	"context"
	"fmt"
	"time"

	"badmintonhub/internal/platform/cursor"
	"badmintonhub/internal/platform/id"
	"badmintonhub/internal/platform/outbox"
	"github.com/jackc/pgx/v5"
)

// Roles a player can hold in a case they can see.
const (
	RoleReporter = "REPORTER"
	RoleTarget   = "TARGET"
)

// AppealWindow is how long after a decision (the case's updatedAt) the reporter
// or the target may appeal. Appeal applies the same boundary: still open at
// exactly updatedAt+AppealWindow.
const AppealWindow = 7 * 24 * time.Hour

// TopicCaseDecided carries CaseDecidedEvent; the notifications module consumes it.
const TopicCaseDecided = "moderation.case-decided"

// CaseDecidedEvent is published in the same transaction as a decision
// (DECIDED or RESOLVED through Decide). EventID is unique per decision, so a
// case decided again after an appeal produces a new event.
type CaseDecidedEvent struct {
	EventID       string    `json:"eventId"`
	CaseID        string    `json:"caseId"`
	ReporterID    string    `json:"reporterId"`
	TargetActorID string    `json:"targetActorId,omitempty"`
	Status        string    `json:"status"`
	OccurredAt    time.Time `json:"occurredAt"`
}

func enqueueCaseDecided(ctx context.Context, tx pgx.Tx, c Case) error {
	eventID, err := id.New()
	if err != nil {
		return fmt.Errorf("creating case decided event id: %w", err)
	}
	event := CaseDecidedEvent{EventID: "case-decided:" + eventID, CaseID: c.ID, ReporterID: c.ReporterID, TargetActorID: c.TargetActorID, Status: c.Status, OccurredAt: c.UpdatedAt}
	if _, err = outbox.Enqueue(ctx, tx, TopicCaseDecided, event.EventID, event, c.UpdatedAt); err != nil {
		return fmt.Errorf("enqueueing case decided event: %w", err)
	}
	return nil
}

// MyCase is a case as its reporter or its target sees it. A target never
// receives the reporter, the description or the evidence reference.
type MyCase struct {
	ID          string    `json:"id"`
	Role        string    `json:"role"`
	SubjectType string    `json:"subjectType"`
	SubjectID   string    `json:"subjectId"`
	Reason      string    `json:"reason"`
	Status      string    `json:"status"`
	Decision    *string   `json:"decision"`
	Description *string   `json:"description"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
	// Appealed is true once anyone (reporter or target) has appealed the case:
	// a case accepts one appeal in total, not one per person.
	Appealed bool `json:"appealed"`
	// AppealableUntil is the appeal deadline while the case is DECIDED or
	// RESOLVED and has never been appealed; it can already be in the past.
	AppealableUntil *time.Time `json:"appealableUntil"`
}

// MyCasePage is one keyset page of the caller's cases, newest first.
type MyCasePage struct {
	Items      []MyCase
	NextCursor string
}

// projectMyCase turns a stored case into the viewer's view of it. The viewer
// must be the reporter or the target; a viewer who is both is the reporter.
func projectMyCase(c Case, appealed bool, viewer string) MyCase {
	view := MyCase{ID: c.ID, Role: RoleTarget, SubjectType: c.SubjectType, SubjectID: c.SubjectID, Reason: c.Reason, Status: c.Status, CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt, Appealed: appealed}
	if c.ReporterID == viewer {
		view.Role = RoleReporter
		description := c.Description
		view.Description = &description
	}
	if oneOf(c.Status, "DECIDED", "RESOLVED", "REOPENED") && c.Decision != "" {
		decision := c.Decision
		view.Decision = &decision
	}
	if oneOf(c.Status, "DECIDED", "RESOLVED") && !appealed {
		until := c.UpdatedAt.UTC().Add(AppealWindow)
		view.AppealableUntil = &until
	}
	return view
}

// ViewAfterAppeal is the appellant's view of the case their appeal reopened:
// the same projection as MyCases, so a target who appeals never receives the
// reporter, the description or the evidence reference.
func ViewAfterAppeal(c Case, appellant string) MyCase {
	return projectMyCase(c, true, appellant)
}

// MyCases pages the cases where the account is the reporter or the target,
// newest first. limit defaults to 20 and is capped at 100. A target sees a case
// only once an admin has decided it: telling someone they were reported before
// anyone has looked would expose a report the admin may dismiss, and invite
// retaliation against the reporter.
func (s *Service) MyCases(ctx context.Context, accountID string, limit int, pageCursor string) (MyCasePage, error) {
	if accountID == "" {
		return MyCasePage{}, ErrInvalid
	}
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}
	var before *time.Time
	var beforeID string
	if pageCursor != "" {
		at, cursorID, err := cursor.Decode(pageCursor)
		if err != nil {
			return MyCasePage{}, ErrInvalid
		}
		before, beforeID = &at, cursorID
	}
	rows, err := s.pool.Query(ctx, `SELECT c.id::text,c.subject_type,c.subject_id::text,c.reporter_id::text,coalesce(c.target_actor_id::text,''),c.reason,c.description,c.status,c.decision,c.created_at,c.updated_at,EXISTS(SELECT 1 FROM moderation.case_appeals a WHERE a.case_id=c.id)
FROM moderation.cases c WHERE (c.reporter_id::text=$1 OR (c.target_actor_id::text=$1 AND EXISTS(SELECT 1 FROM moderation.case_audit d WHERE d.case_id=c.id AND d.action='DECIDE'))) AND ($2::timestamptz IS NULL OR (c.created_at,c.id::text)<($2,$3::text)) ORDER BY c.created_at DESC,c.id::text DESC LIMIT $4`, accountID, before, beforeID, limit+1)
	if err != nil {
		return MyCasePage{}, fmt.Errorf("listing own moderation cases: %w", err)
	}
	defer rows.Close()
	items := make([]MyCase, 0, limit+1)
	for rows.Next() {
		var c Case
		var appealed bool
		if err = rows.Scan(&c.ID, &c.SubjectType, &c.SubjectID, &c.ReporterID, &c.TargetActorID, &c.Reason, &c.Description, &c.Status, &c.Decision, &c.CreatedAt, &c.UpdatedAt, &appealed); err != nil {
			return MyCasePage{}, fmt.Errorf("scanning own moderation case: %w", err)
		}
		items = append(items, projectMyCase(c, appealed, accountID))
	}
	if err = rows.Err(); err != nil {
		return MyCasePage{}, fmt.Errorf("listing own moderation cases: %w", err)
	}
	page := MyCasePage{Items: items}
	if len(items) > limit {
		page.Items = items[:limit]
		last := page.Items[limit-1]
		page.NextCursor = cursor.Encode(last.CreatedAt, last.ID)
	}
	return page, nil
}
