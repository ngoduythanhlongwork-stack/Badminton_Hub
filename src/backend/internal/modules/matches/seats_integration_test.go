//go:build integration

package matches

import (
	"context"
	"errors"
	"testing"
	"time"
)

// feeMatch publishes a match with a fee and one place, starting at start.
func feeMatch(t *testing.T, r *PostgresRepository, id, host string, start time.Time, mode JoinMode) {
	t.Helper()
	at := start.Add(-20 * time.Hour)
	m := Match{ID: id, HostID: host, Title: "Kèo có phí", Description: "Mô tả", Venue: VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: start, EndAt: start.Add(time.Hour), Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: 1, FeeMinor: 80_000, Currency: "VND", CancellationPolicyVersion: "MVP-2026-12-D33", JoinMode: mode, CourtAttested: true, CourtAttestedAt: at, Status: StatusDraft, CreatedAt: at, UpdatedAt: at}
	if _, err := r.Create(context.Background(), m, testContact); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Publish(context.Background(), host, id, at); err != nil {
		t.Fatal(err)
	}
}

const (
	seatHost  = "e1000000-0000-4000-8000-000000000001"
	seatMatch = "e2000000-0000-4000-8000-000000000001"
	seatOne   = "e3000000-0000-4000-8000-000000000001"
	seatTwo   = "e3000000-0000-4000-8000-000000000002"
)

// The fee is between the player and the Host (D-33), so it never stands
// between a player and their place (MA-AC03).
func TestFeeDoesNotDelayJoining(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	feeMatch(t, r, seatMatch, seatHost, start, JoinInstant)
	p, err := r.Join(ctx, seatOne, seatMatch, "now", start.Add(-10*time.Hour))
	if err != nil || p.Status != ParticipationJoined {
		t.Fatalf("instant join=%+v error=%v", p, err)
	}

	const approval = "e2000000-0000-4000-8000-000000000002"
	feeMatch(t, r, approval, seatHost, start, JoinApproval)
	p, err = r.Join(ctx, seatTwo, approval, "ask", start.Add(-10*time.Hour))
	if err != nil || p.Status != ParticipationRequested {
		t.Fatalf("request=%+v error=%v", p, err)
	}
	p, err = r.Decide(ctx, seatHost, approval, p.ID, "yes", ParticipationJoined, "", start.Add(-9*time.Hour))
	if err != nil || p.Status != ParticipationJoined {
		t.Fatalf("approved=%+v error=%v", p, err)
	}
}

// approveBoth asks for the one place twice, approves the first player, runs
// between and returns the outcome of approving the second.
func approveBoth(t *testing.T, r *PostgresRepository, start, approveSecondAt time.Time, between func(first Participation)) (Participation, error) {
	t.Helper()
	ctx := context.Background()
	feeMatch(t, r, seatMatch, seatHost, start, JoinApproval)
	at := start.Add(-10 * time.Hour)
	first, err := r.Join(ctx, seatOne, seatMatch, "one", at)
	if err != nil {
		t.Fatal(err)
	}
	second, err := r.Join(ctx, seatTwo, seatMatch, "two", at)
	if err != nil {
		t.Fatal(err)
	}
	if first, err = r.Decide(ctx, seatHost, seatMatch, first.ID, "yes-one", ParticipationJoined, "", at); err != nil {
		t.Fatal(err)
	}
	between(first)
	_, decideErr := r.Decide(ctx, seatHost, seatMatch, second.ID, "yes-two", ParticipationJoined, "", approveSecondAt)
	stored, err := r.Participation(ctx, second.ID)
	if err != nil {
		t.Fatal(err)
	}
	return stored, decideErr
}

// MA-AC10: the refused player stays a request; there is no state in between.
func TestApprovingPastTheLastPlaceIsRefused(t *testing.T) {
	r := integrationRepo(t)
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	second, err := approveBoth(t, r, start, start.Add(-9*time.Hour), func(Participation) {})
	if !errors.Is(err, ErrFull) || second.Status != ParticipationRequested {
		t.Fatalf("second=%s error=%v, want REQUESTED and ErrFull", second.Status, err)
	}
}

// Check-in opens 30 minutes before the start, while the Host can still approve
// people: someone already on court must not lose their place or their evening.
func TestCheckedInPlayerKeepsTheirPlace(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	second, err := approveBoth(t, r, start, start.Add(-10*time.Minute), func(first Participation) {
		if _, err := r.RecordAttendance(ctx, seatHost, first.ID, "in", ParticipationCheckedIn, "", start.Add(-20*time.Minute)); err != nil {
			t.Fatal(err)
		}
	})
	if !errors.Is(err, ErrFull) || second.Status != ParticipationRequested {
		t.Errorf("second=%s error=%v, want REQUESTED and ErrFull", second.Status, err)
	}
	m, err := r.PublicDetail(ctx, "", seatMatch)
	if err != nil || m.Occupied != 1 {
		t.Errorf("occupied=%d error=%v, want 1", m.Occupied, err)
	}

	const overlapping = "e2000000-0000-4000-8000-000000000003"
	feeMatch(t, r, overlapping, "e1000000-0000-4000-8000-000000000002", start.Add(30*time.Minute), JoinInstant)
	if _, err = r.Join(ctx, seatOne, overlapping, "elsewhere", start.Add(-10*time.Minute)); !errors.Is(err, ErrScheduleConflict) {
		t.Errorf("joining an overlapping match: error=%v, want ErrScheduleConflict", err)
	}
}

// A Host can still cancel in the last half hour, after people have checked in.
// They must hear of it, and be free to play somewhere else.
func TestCancellingTellsAndFreesACheckedInPlayer(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	feeMatch(t, r, seatMatch, seatHost, start, JoinInstant)
	p, err := r.Join(ctx, seatOne, seatMatch, "in", start.Add(-10*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = r.RecordAttendance(ctx, seatHost, p.ID, "here", ParticipationCheckedIn, "", start.Add(-20*time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.CancelMatch(ctx, seatHost, seatMatch, "off", "Sân mất điện", start.Add(-10*time.Minute)); err != nil {
		t.Fatal(err)
	}
	stored, err := r.Participation(ctx, p.ID)
	if err != nil || stored.Status != ParticipationCancelled || stored.DecisionReason != "Sân mất điện" {
		t.Errorf("stored=%+v error=%v, want CANCELLED with the Host's reason", stored, err)
	}
	var told int
	if err = r.pool.QueryRow(ctx, `SELECT count(*) FROM platform.outbox_messages WHERE topic='matches.cancelled' AND payload->>'PlayerID'=$1`, seatOne).Scan(&told); err != nil || told != 1 {
		t.Errorf("cancellation events=%d error=%v, want 1", told, err)
	}
	const elsewhere = "e2000000-0000-4000-8000-000000000003"
	feeMatch(t, r, elsewhere, "e1000000-0000-4000-8000-000000000002", start.Add(30*time.Minute), JoinInstant)
	if _, err = r.Join(ctx, seatOne, elsewhere, "elsewhere", start.Add(-5*time.Minute)); err != nil {
		t.Errorf("joining another match after the cancellation: %v", err)
	}
}

// "Vắng" gives the seat back, so taking the answer back needs a free seat and
// a free evening again (MA-BR03).
func TestCorrectingAnAbsenceNeedsAFreePlace(t *testing.T) {
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	absent := func(t *testing.T, r *PostgresRepository, first Participation) {
		t.Helper()
		if _, err := r.RecordAttendance(ctx, seatHost, first.ID, "absent", ParticipationNoShow, "", start.Add(-20*time.Minute)); err != nil {
			t.Fatal(err)
		}
	}
	correct := func(r *PostgresRepository, first Participation) (Participation, error) {
		return r.RecordAttendance(ctx, seatHost, first.ID, "present", ParticipationCheckedIn, "", start.Add(-5*time.Minute))
	}

	t.Run("place given away", func(t *testing.T) {
		r := integrationRepo(t)
		var first Participation
		if _, err := approveBoth(t, r, start, start.Add(-10*time.Minute), func(p Participation) { first = p; absent(t, r, p) }); err != nil {
			t.Fatal(err)
		}
		if _, err := correct(r, first); !errors.Is(err, ErrFull) {
			t.Errorf("correction error=%v, want ErrFull", err)
		}
		if stored, err := r.Participation(ctx, first.ID); err != nil || stored.Status != ParticipationNoShow {
			t.Errorf("stored=%s error=%v, want NO_SHOW", stored.Status, err)
		}
	})
	t.Run("playing elsewhere", func(t *testing.T) {
		r := integrationRepo(t)
		feeMatch(t, r, seatMatch, seatHost, start, JoinInstant)
		first, err := r.Join(ctx, seatOne, seatMatch, "in", start.Add(-10*time.Hour))
		if err != nil {
			t.Fatal(err)
		}
		absent(t, r, first)
		const elsewhere = "e2000000-0000-4000-8000-000000000003"
		feeMatch(t, r, elsewhere, "e1000000-0000-4000-8000-000000000002", start.Add(30*time.Minute), JoinInstant)
		if _, err = r.Join(ctx, seatOne, elsewhere, "elsewhere", start.Add(-10*time.Minute)); err != nil {
			t.Fatal(err)
		}
		if _, err = correct(r, first); !errors.Is(err, ErrScheduleConflict) {
			t.Errorf("correction error=%v, want ErrScheduleConflict", err)
		}
	})
	t.Run("place still free", func(t *testing.T) {
		r := integrationRepo(t)
		feeMatch(t, r, seatMatch, seatHost, start, JoinInstant)
		first, err := r.Join(ctx, seatOne, seatMatch, "in", start.Add(-10*time.Hour))
		if err != nil {
			t.Fatal(err)
		}
		absent(t, r, first)
		if p, err := correct(r, first); err != nil || p.Status != ParticipationCheckedIn {
			t.Errorf("corrected=%s error=%v, want CHECKED_IN", p.Status, err)
		}
	})
}

// A match that is off has no attendance: checking someone in would block their
// evening again.
func TestACancelledMatchTakesNoAttendance(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	feeMatch(t, r, seatMatch, seatHost, start, JoinInstant)
	p, err := r.Join(ctx, seatOne, seatMatch, "in", start.Add(-10*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = r.RecordAttendance(ctx, seatHost, p.ID, "absent", ParticipationNoShow, "", start.Add(-20*time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.CancelMatch(ctx, seatHost, seatMatch, "off", "Sân mất điện", start.Add(-10*time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.RecordAttendance(ctx, seatHost, p.ID, "present", ParticipationCheckedIn, "", start.Add(-5*time.Minute)); !errors.Is(err, ErrReviewNotAllowed) {
		t.Errorf("attendance on a cancelled match: error=%v, want ErrReviewNotAllowed", err)
	}
}

func TestACheckedInPlayerIsAlreadyParticipating(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
	feeMatch(t, r, seatMatch, seatHost, start, JoinInstant)
	if _, err := r.pool.Exec(ctx, `UPDATE matches.matches SET capacity=2,status='OPEN' WHERE id=$1`, seatMatch); err != nil {
		t.Fatal(err)
	}
	p, err := r.Join(ctx, seatOne, seatMatch, "in", start.Add(-10*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = r.RecordAttendance(ctx, seatHost, p.ID, "here", ParticipationCheckedIn, "", start.Add(-20*time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.Join(ctx, seatOne, seatMatch, "again", start.Add(-10*time.Minute)); !errors.Is(err, ErrAlreadyParticipating) {
		t.Errorf("joining twice: error=%v, want ErrAlreadyParticipating", err)
	}
}
