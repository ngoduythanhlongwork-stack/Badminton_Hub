package main

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"strings"
	"testing"
)

// The fixture rewrites match history, so it must never run by accident against a real database.
func TestRunRefusesWithoutOptIn(t *testing.T) {
	t.Setenv("E2E_FIXTURES", "")
	t.Setenv("DATABASE_URL", "postgres://unused")
	var stdout bytes.Buffer
	err := run(context.Background(), []string{"complete-match", "00000000-0000-4000-8000-000000000001"}, &stdout, slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err == nil || !strings.Contains(err.Error(), "E2E_FIXTURES=1") {
		t.Fatalf("err=%v", err)
	}
	if stdout.Len() != 0 {
		t.Fatalf("stdout=%q", stdout.String())
	}
}

func TestRunRejectsUnknownCommand(t *testing.T) {
	t.Setenv("E2E_FIXTURES", "1")
	for _, args := range [][]string{nil, {"complete-match"}, {"drop-everything", "x"}} {
		err := run(context.Background(), args, io.Discard, slog.New(slog.NewTextHandler(io.Discard, nil)))
		if err == nil || !strings.Contains(err.Error(), "usage:") {
			t.Fatalf("args=%v err=%v", args, err)
		}
	}
}
