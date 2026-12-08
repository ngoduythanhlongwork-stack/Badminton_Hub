package httpapi

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http/httptest"
	"testing"

	"badmintonhub/internal/modules/moderation"
)

type stubSubjects struct {
	value any
	err   error
}

func (s stubSubjects) CaseSubject(context.Context, string, string) (any, error) {
	return s.value, s.err
}

// The preview is a convenience: a failing lookup must leave the case detail
// usable with subject null rather than failing the whole request.
func TestCaseSubjectFailureIsNull(t *testing.T) {
	request := httptest.NewRequest("GET", "/api/v1/admin/moderation/cases/c1", nil)
	c := moderation.Case{ID: "c1", SubjectType: "MATCH", SubjectID: "m1"}
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	if got := (R1Routes{Logger: quiet}).caseSubject(request, c); got != nil {
		t.Fatalf("no resolver: got %#v", got)
	}
	if got := (R1Routes{Logger: quiet, CaseSubjects: stubSubjects{err: errors.New("down")}}).caseSubject(request, c); got != nil {
		t.Fatalf("failing resolver: got %#v", got)
	}
	want := UserSubject{Kind: "USER", DisplayName: "Lan"}
	if got := (R1Routes{Logger: quiet, CaseSubjects: stubSubjects{value: want}}).caseSubject(request, c); got != want {
		t.Fatalf("got %#v, want %#v", got, want)
	}
}
