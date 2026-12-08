//go:build integration

package moderation

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"badmintonhub/internal/platform/clock"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

func TestMyCasesAndDecisionEvents(t *testing.T) {
	ctx := context.Background()
	pool := testdb.Open(t)
	runner, err := platformmigrations.NewRunner(pool, Migrations())
	if err != nil {
		t.Fatal(err)
	}
	if err = runner.Up(ctx); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 8, 9, 0, 0, 0, time.UTC)
	clk := &clock.Fixed{Time: now}
	service, err := NewService(pool, clk)
	if err != nil {
		t.Fatal(err)
	}
	reporter, target, admin, stranger := "e1000000-0000-4000-8000-000000000001", "e1000000-0000-4000-8000-000000000002", "e1000000-0000-4000-8000-000000000003", "e1000000-0000-4000-8000-000000000004"
	first, err := service.Report(ctx, ReportRequest{ReporterID: reporter, SubjectType: "USER", SubjectID: target, TargetActorID: target, Reason: "HARASSMENT", Description: "private words", EvidenceRef: "evidence/1"})
	if err != nil {
		t.Fatal(err)
	}
	clk.Time = now.Add(time.Minute)
	second, err := service.Report(ctx, ReportRequest{ReporterID: reporter, SubjectType: "MATCH", SubjectID: "e1000000-0000-4000-8000-0000000000a1", Reason: "SPAM", Description: "no target"})
	if err != nil {
		t.Fatal(err)
	}

	// Newest first, keyset pages, and only the parties see a case.
	page, err := service.MyCases(ctx, reporter, 1, "")
	if err != nil || len(page.Items) != 1 || page.Items[0].ID != second.ID || page.NextCursor == "" {
		t.Fatalf("page1=%+v err=%v", page, err)
	}
	page, err = service.MyCases(ctx, reporter, 1, page.NextCursor)
	if err != nil || len(page.Items) != 1 || page.Items[0].ID != first.ID || page.NextCursor != "" {
		t.Fatalf("page2=%+v err=%v", page, err)
	}
	// The target is not told about a report until an admin has decided it.
	if undecided, err := service.MyCases(ctx, target, 20, ""); err != nil || len(undecided.Items) != 0 {
		t.Fatalf("target sees an undecided case: page=%+v err=%v", undecided, err)
	}
	if none, err := service.MyCases(ctx, stranger, 20, ""); err != nil || len(none.Items) != 0 {
		t.Fatalf("stranger page=%+v err=%v", none, err)
	}
	if _, err = service.MyCases(ctx, reporter, 20, "abc"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("bad cursor err=%v", err)
	}

	// Deciding publishes one event naming both parties.
	if _, err = service.Assign(ctx, first.ID, admin); err != nil {
		t.Fatal(err)
	}
	clk.Time = now.Add(time.Hour)
	if _, err = service.Decide(ctx, first.ID, admin, "warned", false); err != nil {
		t.Fatal(err)
	}
	var raw []byte
	if err = pool.QueryRow(ctx, `SELECT payload FROM platform.outbox_messages WHERE topic=$1`, TopicCaseDecided).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var event CaseDecidedEvent
	if err = json.Unmarshal(raw, &event); err != nil || event.CaseID != first.ID || event.ReporterID != reporter || event.TargetActorID != target || event.Status != "DECIDED" || event.EventID == "" {
		t.Fatalf("event=%+v err=%v", event, err)
	}
	decided, err := service.MyCases(ctx, target, 20, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(decided.Items) != 1 || decided.Items[0].Role != RoleTarget || decided.Items[0].Description != nil {
		t.Fatalf("target page after the decision=%+v", decided)
	}
	view := decided.Items[0]
	if view.Decision == nil || *view.Decision != "warned" || view.Appealed || view.AppealableUntil == nil || !view.AppealableUntil.Equal(now.Add(time.Hour).Add(AppealWindow)) {
		t.Fatalf("decided view=%+v", view)
	}

	// The target appeals; the reporter can no longer appeal the same case.
	appealed, err := service.Appeal(ctx, first.ID, target, "unfair")
	if err != nil {
		t.Fatal(err)
	}
	if own := ViewAfterAppeal(appealed, target); own.Role != RoleTarget || own.Description != nil || !own.Appealed {
		t.Fatalf("the target's view after appealing=%+v", own)
	}
	afterAppeal, err := service.MyCases(ctx, reporter, 20, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range afterAppeal.Items {
		if item.ID == first.ID && (!item.Appealed || item.AppealableUntil != nil || item.Status != "REOPENED") {
			t.Fatalf("after appeal=%+v", item)
		}
	}
	if _, err = service.Assign(ctx, first.ID, admin); err != nil {
		t.Fatal(err)
	}
	if _, err = service.Decide(ctx, first.ID, admin, "upheld", true); err != nil {
		t.Fatal(err)
	}
	if _, err = service.Appeal(ctx, first.ID, reporter, "me too"); !errors.Is(err, ErrConflict) {
		t.Fatalf("second appeal by the other party err=%v, want ErrConflict", err)
	}
	var events int
	if err = pool.QueryRow(ctx, `SELECT count(DISTINCT idempotency_key) FROM platform.outbox_messages WHERE topic=$1`, TopicCaseDecided).Scan(&events); err != nil || events != 2 {
		t.Fatalf("each decision must publish its own event: events=%d err=%v", events, err)
	}
}
