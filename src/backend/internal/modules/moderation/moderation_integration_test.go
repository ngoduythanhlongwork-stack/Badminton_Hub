//go:build integration

package moderation

import (
	"context"
	"errors"
	"testing"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

func TestCaseTransitions(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	service, err := NewService(pool, clock.System{})
	if err != nil {
		t.Fatal(err)
	}
	reporter, target := "c2000000-0000-4000-8000-000000000001", "c2000000-0000-4000-8000-000000000002"
	admin, other := "c2000000-0000-4000-8000-000000000003", "c2000000-0000-4000-8000-000000000004"
	if _, err = service.Report(ctx, ReportRequest{ReporterID: reporter, SubjectType: "USER", SubjectID: "not-a-uuid", Reason: "SPAM", Description: "spam"}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("non-UUID subjectId err=%v, want ErrInvalid", err)
	}
	if _, err = service.Report(ctx, ReportRequest{ReporterID: reporter, SubjectType: "USER", SubjectID: target, TargetActorID: "not-a-uuid", Reason: "SPAM", Description: "spam"}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("non-UUID targetActorId err=%v, want ErrInvalid", err)
	}
	c, err := service.Report(ctx, ReportRequest{ReporterID: reporter, SubjectType: "USER", SubjectID: target, TargetActorID: target, Reason: "SPAM", Description: "spam"})
	if err != nil || c.Status != "SUBMITTED" {
		t.Fatalf("report=%+v err=%v", c, err)
	}
	if _, err = service.Decide(ctx, c.ID, admin, "no", true); !errors.Is(err, ErrConflict) {
		t.Fatalf("decide on SUBMITTED err=%v", err)
	}
	assigned, err := service.Assign(ctx, c.ID, admin)
	if err != nil || assigned.Status != "IN_REVIEW" {
		t.Fatalf("assign=%+v err=%v", assigned, err)
	}
	again, err := service.Assign(ctx, c.ID, admin)
	if err != nil || again.Status != "IN_REVIEW" || again.AssigneeID != admin {
		t.Fatalf("second assign=%+v err=%v", again, err)
	}
	detail, err := service.CaseDetail(ctx, c.ID)
	if err != nil {
		t.Fatal(err)
	}
	assigns := 0
	for _, entry := range detail.Audit {
		if entry.Action == "ASSIGN" {
			assigns++
		}
	}
	if assigns != 1 {
		t.Fatalf("ASSIGN audit rows=%d", assigns)
	}
	if _, err = service.Assign(ctx, c.ID, other); !errors.Is(err, ErrConflict) {
		t.Fatalf("assign by other admin err=%v", err)
	}
	decided, err := service.Decide(ctx, c.ID, admin, "resolved", true)
	if err != nil || decided.Status != "RESOLVED" {
		t.Fatalf("decide=%+v err=%v", decided, err)
	}
	if _, err = service.Assign(ctx, c.ID, admin); !errors.Is(err, ErrConflict) {
		t.Fatalf("assign on RESOLVED err=%v", err)
	}
}
