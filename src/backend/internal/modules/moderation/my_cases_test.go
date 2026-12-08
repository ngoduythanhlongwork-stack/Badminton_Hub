package moderation

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

const (
	testReporter = "d1000000-0000-4000-8000-000000000001"
	testTarget   = "d1000000-0000-4000-8000-000000000002"
)

func decidedCase(status string) Case {
	return Case{ID: "d1000000-0000-4000-8000-0000000000c1", SubjectType: "MESSAGE", SubjectID: "d1000000-0000-4000-8000-0000000000s1", ReporterID: testReporter, TargetActorID: testTarget, Reason: "HARASSMENT", Description: "reporter's private account of events", EvidenceRef: "evidence/secret.png", Status: status, Decision: "message hidden", CreatedAt: time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC), UpdatedAt: time.Date(2026, 12, 2, 9, 0, 0, 0, time.UTC)}
}

// A target must learn the outcome of a case about them without learning who
// reported them or what the reporter wrote: that would invite retaliation.
func TestTargetViewNeverCarriesReporterDetails(t *testing.T) {
	view := projectMyCase(decidedCase("DECIDED"), false, testTarget)
	if view.Role != RoleTarget || view.Description != nil {
		t.Fatalf("target view=%+v", view)
	}
	body, err := json.Marshal(view)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{testReporter, "reporter's private account", "evidence/secret.png", "reporterId", "evidenceRef"} {
		if strings.Contains(string(body), secret) {
			t.Fatalf("target JSON leaks %q: %s", secret, body)
		}
	}
	if view.Decision == nil || *view.Decision != "message hidden" {
		t.Fatalf("target must see the decision: %+v", view)
	}
}

func TestReporterViewKeepsOwnDescription(t *testing.T) {
	view := projectMyCase(decidedCase("SUBMITTED"), false, testReporter)
	if view.Role != RoleReporter || view.Description == nil || *view.Description != "reporter's private account of events" {
		t.Fatalf("reporter view=%+v", view)
	}
	// A reporter who also named themselves as target is still the reporter.
	self := decidedCase("SUBMITTED")
	self.TargetActorID = testReporter
	if got := projectMyCase(self, false, testReporter); got.Role != RoleReporter || got.Description == nil {
		t.Fatalf("self-target view=%+v", got)
	}
}

// The decision text only exists once an admin has decided; before that (and
// while a reopened case is back IN_REVIEW) nothing may be shown.
func TestDecisionOnlyAfterADecision(t *testing.T) {
	for status, want := range map[string]bool{"SUBMITTED": false, "IN_REVIEW": false, "DECIDED": true, "RESOLVED": true, "REOPENED": true} {
		view := projectMyCase(decidedCase(status), false, testReporter)
		if (view.Decision != nil) != want {
			t.Errorf("%s: decision=%v, want present=%v", status, view.Decision, want)
		}
	}
}

// Appeal accepts one appeal per case (from either party) within AppealWindow of
// the decision; appealableUntil must mirror exactly that rule.
func TestAppealableUntilMirrorsTheAppealRule(t *testing.T) {
	deadline := time.Date(2026, 12, 9, 9, 0, 0, 0, time.UTC)
	for status, want := range map[string]bool{"SUBMITTED": false, "IN_REVIEW": false, "DECIDED": true, "RESOLVED": true, "REOPENED": false} {
		view := projectMyCase(decidedCase(status), false, testTarget)
		if (view.AppealableUntil != nil) != want {
			t.Errorf("%s: appealableUntil=%v, want present=%v", status, view.AppealableUntil, want)
		}
		if want && !view.AppealableUntil.Equal(deadline) {
			t.Errorf("%s: appealableUntil=%v, want %v", status, view.AppealableUntil, deadline)
		}
	}
	appealedByOther := projectMyCase(decidedCase("RESOLVED"), true, testTarget)
	if !appealedByOther.Appealed || appealedByOther.AppealableUntil != nil {
		t.Fatalf("an appeal by anyone closes the case to further appeals: %+v", appealedByOther)
	}
}
