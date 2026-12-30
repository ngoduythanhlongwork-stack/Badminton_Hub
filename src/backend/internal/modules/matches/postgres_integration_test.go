//go:build integration

package matches

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"badmintonhub/internal/modules/venues"
	platformmigrations "badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
)

func integrationRepo(t *testing.T) *PostgresRepository {
	t.Helper()
	p := testdb.Open(t)
	runner, e := platformmigrations.NewRunner(p, venues.Catalog(), Catalog())
	if e != nil {
		t.Fatal(e)
	}
	if e = runner.Up(context.Background()); e != nil {
		t.Fatal(e)
	}
	return NewPostgresRepository(p)
}
func seededOpen(t *testing.T, r *PostgresRepository, id, host string, start, end time.Time, capacity int) Match {
	t.Helper()
	m := Match{ID: id, HostID: host, Title: "Kèo", Description: "Mô tả", Venue: VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: start, EndAt: end, Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: capacity, Currency: "VND", PaymentInstructionVersion: 1, CancellationPolicyVersion: "MVP-2026-10-D15", JoinMode: JoinInstant, CourtAttested: true, CourtAttestedAt: time.Now().UTC(), Status: StatusDraft, CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC()}
	if _, e := r.Create(context.Background(), m, testContact); e != nil {
		t.Fatal(e)
	}
	out, e := r.Publish(context.Background(), host, id, time.Now().UTC())
	if e != nil {
		t.Fatal(e)
	}
	return out
}

func seededPaid(t *testing.T, r *PostgresRepository, id, host string, start time.Time, capacity int) Match {
	t.Helper()
	m := Match{ID: id, HostID: host, Title: "Kèo có cọc", Description: "Mô tả", Venue: VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: start, EndAt: start.Add(time.Hour), Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: capacity, FeeMinor: 100_000, DepositMinor: 30_000, Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản theo mã lượt", PaymentInstructionVersion: 1, CancellationPolicyVersion: "MVP-2026-10-D15", JoinMode: JoinInstant, CourtAttested: true, CourtAttestedAt: time.Now().UTC(), Status: StatusDraft, CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC()}
	if _, err := r.Create(context.Background(), m, testContact); err != nil {
		t.Fatal(err)
	}
	out, err := r.Publish(context.Background(), host, id, time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	return out
}
func TestConcurrentLastSlotIsNeverOverAllocated(t *testing.T) {
	r := integrationRepo(t)
	start := time.Now().UTC().Add(24 * time.Hour)
	mid := "20000000-0000-4000-8000-000000000001"
	seededOpen(t, r, mid, "30000000-0000-4000-8000-000000000001", start, start.Add(time.Hour), 1)
	players := []string{"40000000-0000-4000-8000-000000000001", "40000000-0000-4000-8000-000000000002"}
	ready := make(chan struct{})
	var wg sync.WaitGroup
	errs := make([]error, 2)
	for i := range players {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-ready
			_, errs[i] = r.Join(context.Background(), players[i], mid, "race", time.Now().UTC())
		}(i)
	}
	close(ready)
	wg.Wait()
	success, full := 0, 0
	for _, e := range errs {
		if e == nil {
			success++
		} else if errors.Is(e, ErrFull) || errors.Is(e, ErrNotOpen) {
			full++
		} else {
			t.Fatalf("unexpected race error: %v", e)
		}
	}
	if success != 1 || full != 1 {
		t.Fatalf("success=%d full=%d", success, full)
	}
}
func TestScheduleOverlapRejectsButAdjacentAllows(t *testing.T) {
	r := integrationRepo(t)
	start := time.Now().UTC().Add(24 * time.Hour)
	player := "50000000-0000-4000-8000-000000000001"
	host := "60000000-0000-4000-8000-000000000001"
	m1 := "70000000-0000-4000-8000-000000000001"
	m2 := "70000000-0000-4000-8000-000000000002"
	m3 := "70000000-0000-4000-8000-000000000003"
	seededOpen(t, r, m1, host, start, start.Add(time.Hour), 2)
	seededOpen(t, r, m2, host, start.Add(time.Hour), start.Add(2*time.Hour), 2)
	seededOpen(t, r, m3, host, start.Add(30*time.Minute), start.Add(90*time.Minute), 2)
	if _, e := r.Join(context.Background(), player, m1, "one", time.Now().UTC()); e != nil {
		t.Fatal(e)
	}
	if _, e := r.Join(context.Background(), player, m2, "two", time.Now().UTC()); e != nil {
		t.Fatalf("adjacent rejected: %v", e)
	}
	if _, e := r.Join(context.Background(), player, m3, "three", time.Now().UTC()); !errors.Is(e, ErrScheduleConflict) {
		t.Fatalf("overlap result: %v", e)
	}
}

func TestConcurrentSameIdempotencyKeyReturnsOneParticipation(t *testing.T) {
	r := integrationRepo(t)
	start := time.Now().UTC().Add(24 * time.Hour)
	matchID := "80000000-0000-4000-8000-000000000001"
	playerID := "81000000-0000-4000-8000-000000000001"
	seededOpen(t, r, matchID, "82000000-0000-4000-8000-000000000001", start, start.Add(time.Hour), 2)
	ready := make(chan struct{})
	results := make([]Participation, 2)
	errs := make([]error, 2)
	var wg sync.WaitGroup
	for index := range results {
		wg.Add(1)
		go func(index int) {
			defer wg.Done()
			<-ready
			results[index], errs[index] = r.Join(context.Background(), playerID, matchID, "same-command", time.Now().UTC())
		}(index)
	}
	close(ready)
	wg.Wait()
	if errs[0] != nil || errs[1] != nil || results[0].ID == "" || results[0].ID != results[1].ID {
		t.Fatalf("results=%+v errors=%v", results, errs)
	}
}

func TestPaidHoldOccupiesSlotAndExpiryReportRaceRevivesIt(t *testing.T) {
	r := integrationRepo(t)
	t0 := time.Now().UTC()
	matchID := "90000000-0000-4000-8000-000000000001"
	hostID := "91000000-0000-4000-8000-000000000001"
	playerID := "92000000-0000-4000-8000-000000000001"
	seededPaid(t, r, matchID, hostID, t0.Add(4*time.Hour), 1)
	participation, err := r.Join(context.Background(), playerID, matchID, "paid-join", t0)
	if err != nil {
		t.Fatal(err)
	}
	if participation.Status != ParticipationAwaitingPayment || participation.Hold == nil || !participation.Hold.ExpiresAt.Equal(t0.Add(30*time.Minute)) {
		t.Fatalf("participation=%+v", participation)
	}
	if _, err = r.Join(context.Background(), "93000000-0000-4000-8000-000000000001", matchID, "last-slot", t0); !errors.Is(err, ErrNotOpen) && !errors.Is(err, ErrFull) {
		t.Fatalf("second join error=%v", err)
	}
	if count, expireErr := r.ExpireDueHolds(context.Background(), t0.Add(31*time.Minute), 10); expireErr != nil || count != 1 {
		t.Fatalf("expired=%d error=%v", count, expireErr)
	}
	revived, err := r.ExtendHold(context.Background(), playerID, participation.ID, t0.Add(29*time.Minute))
	if err != nil {
		t.Fatalf("valid report lost expiry race: %v", err)
	}
	if revived.Status != ParticipationAwaitingPayment || revived.Hold == nil || !revived.Hold.ExpiresAt.Equal(t0.Add(149*time.Minute)) {
		t.Fatalf("revived=%+v", revived)
	}
	again, err := r.ExtendHold(context.Background(), playerID, participation.ID, t0.Add(60*time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	if delta := again.Hold.ExpiresAt.Sub(t0.Add(149 * time.Minute)); delta < -time.Microsecond || delta > time.Microsecond {
		t.Fatalf("repeated report extended deadline to %s", again.Hold.ExpiresAt)
	}
}

// A match with a fee but no deposit joins the player straight away, so there is
// no hold to extend. A transfer report on it must say "no hold" rather than
// "not found": the outbox treats not-found as a failure and retries it until
// the message is dead-lettered, while a report without a hold is a no-op.
func TestExtendHoldWithoutHoldIsDistinctFromUnknownParticipation(t *testing.T) {
	r := integrationRepo(t)
	t0 := time.Now().UTC()
	matchID := "9a000000-0000-4000-8000-000000000001"
	hostID := "9b000000-0000-4000-8000-000000000001"
	playerID := "9c000000-0000-4000-8000-000000000001"
	m := Match{ID: matchID, HostID: hostID, Title: "Kèo chỉ thu phí", Description: "Mô tả", Venue: VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: t0.Add(4 * time.Hour), EndAt: t0.Add(5 * time.Hour), Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: 4, FeeMinor: 80_000, Currency: "VND", PaymentRecipient: "Host", PaymentInstructions: "Chuyển khoản theo mã lượt", PaymentInstructionVersion: 1, CancellationPolicyVersion: "MVP-2026-10-D15", JoinMode: JoinInstant, CourtAttested: true, CourtAttestedAt: t0, Status: StatusDraft, CreatedAt: t0, UpdatedAt: t0}
	if _, err := r.Create(context.Background(), m, testContact); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Publish(context.Background(), hostID, matchID, t0); err != nil {
		t.Fatal(err)
	}
	participation, err := r.Join(context.Background(), playerID, matchID, "fee-only-join", t0)
	if err != nil {
		t.Fatal(err)
	}
	if participation.Status != ParticipationJoined || participation.Hold != nil {
		t.Fatalf("fee-only join=%+v", participation)
	}
	if _, err = r.ExtendHold(context.Background(), playerID, participation.ID, t0.Add(time.Minute)); !errors.Is(err, ErrNoHold) {
		t.Fatalf("report without hold error=%v, want ErrNoHold", err)
	}
	if _, err = r.ExtendHold(context.Background(), "9d000000-0000-4000-8000-000000000001", participation.ID, t0.Add(time.Minute)); !errors.Is(err, ErrForbidden) {
		t.Fatalf("other player error=%v, want ErrForbidden", err)
	}
	if _, err = r.ExtendHold(context.Background(), playerID, "9e000000-0000-4000-8000-000000000001", t0.Add(time.Minute)); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown participation error=%v, want ErrNotFound", err)
	}
	stored, err := r.Participation(context.Background(), participation.ID)
	if err != nil || stored.Status != ParticipationJoined {
		t.Fatalf("stored=%+v error=%v", stored, err)
	}
}

func TestLateAcknowledgementNeverRestoresParticipation(t *testing.T) {
	r := integrationRepo(t)
	t0 := time.Now().UTC()
	matchID := "94000000-0000-4000-8000-000000000001"
	hostID := "95000000-0000-4000-8000-000000000001"
	seededPaid(t, r, matchID, hostID, t0.Add(4*time.Hour), 1)
	participation, err := r.Join(context.Background(), "96000000-0000-4000-8000-000000000001", matchID, "paid-late", t0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = r.ConfirmPayment(context.Background(), hostID, participation.ID, t0.Add(31*time.Minute)); !errors.Is(err, ErrHoldExpired) {
		t.Fatalf("late acknowledgement error=%v", err)
	}
	stored, err := r.Participation(context.Background(), participation.ID)
	if err != nil {
		t.Fatal(err)
	}
	if stored.Status != ParticipationExpired {
		t.Fatalf("status=%s", stored.Status)
	}
}

func TestHostCancellationReleasesJoinedParticipation(t *testing.T) {
	r := integrationRepo(t)
	t0 := time.Now().UTC()
	matchID := "97000000-0000-4000-8000-000000000001"
	hostID := "98000000-0000-4000-8000-000000000001"
	seededPaid(t, r, matchID, hostID, t0.Add(8*time.Hour), 1)
	participation, err := r.Join(context.Background(), "99000000-0000-4000-8000-000000000001", matchID, "cancel-join", t0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = r.ExtendHold(context.Background(), participation.PlayerID, participation.ID, t0.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.ConfirmPayment(context.Background(), hostID, participation.ID, t0.Add(2*time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, err = r.CancelMatch(context.Background(), hostID, matchID, "cancel-match", "Sân đóng cửa", t0.Add(3*time.Minute)); err != nil {
		t.Fatal(err)
	}
	stored, err := r.Participation(context.Background(), participation.ID)
	if err != nil || stored.Status != ParticipationCancelled {
		t.Fatalf("stored=%+v error=%v", stored, err)
	}
}

func TestPublishedCapacityCannotDropBelowOccupied(t *testing.T) {
	r := integrationRepo(t)
	t0 := time.Now().UTC()
	matchID := "a1000000-0000-4000-8000-000000000001"
	hostID := "a2000000-0000-4000-8000-000000000001"
	seededOpen(t, r, matchID, hostID, t0.Add(8*time.Hour), t0.Add(9*time.Hour), 2)
	if _, err := r.Join(context.Background(), "a3000000-0000-4000-8000-000000000001", matchID, "capacity-join", t0); err != nil {
		t.Fatal(err)
	}
	if _, err := r.UpdatePublished(context.Background(), hostID, matchID, "capacity-low", "Mô tả mới", 0, nil, t0.Add(time.Minute)); !errors.Is(err, ErrCapacityBelowOccupied) {
		t.Fatalf("capacity error=%v", err)
	}
	updated, err := r.UpdatePublished(context.Background(), hostID, matchID, "capacity-up", "Mô tả mới", 3, nil, t0.Add(time.Minute))
	if err != nil || updated.Capacity != 3 || updated.Description != "Mô tả mới" {
		t.Fatalf("updated=%+v error=%v", updated, err)
	}
}

func TestPublicListOrdersByStartAndPaginates(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	base := time.Now().UTC().Truncate(time.Second)
	host := "b1000000-0000-4000-8000-000000000001"
	// Created out of start order on purpose; ids sort opposite to start time.
	seededOpen(t, r, "b2000000-0000-4000-8000-000000000001", host, base.Add(72*time.Hour), base.Add(73*time.Hour), 4)
	hostPlays := Match{ID: "b2000000-0000-4000-8000-000000000002", HostID: host, Title: "Kèo", Description: "Mô tả", Venue: VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: base.Add(24 * time.Hour), EndAt: base.Add(25 * time.Hour), Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: 4, Currency: "VND", PaymentInstructionVersion: 1, CancellationPolicyVersion: "MVP-2026-10-D15", JoinMode: JoinInstant, HostPlays: true, CourtAttested: true, CourtAttestedAt: base, Status: StatusDraft, CreatedAt: base, UpdatedAt: base}
	if _, e := r.Create(ctx, hostPlays, testContact); e != nil {
		t.Fatal(e)
	}
	if _, e := r.Publish(ctx, host, hostPlays.ID, base); e != nil {
		t.Fatal(e)
	}
	seededOpen(t, r, "b2000000-0000-4000-8000-000000000003", host, base.Add(48*time.Hour), base.Add(49*time.Hour), 4)
	first, e := r.PublicList(ctx, Filters{Limit: 2})
	if e != nil {
		t.Fatal(e)
	}
	if len(first.Matches) != 2 || first.Matches[0].ID != "b2000000-0000-4000-8000-000000000002" || first.Matches[1].ID != "b2000000-0000-4000-8000-000000000003" || first.NextCursor == "" {
		t.Fatalf("first page = %+v", first)
	}
	if first.Matches[0].Occupied != 1 || first.Matches[1].Occupied != 0 {
		t.Fatalf("occupied = %d, %d", first.Matches[0].Occupied, first.Matches[1].Occupied)
	}
	second, e := r.PublicList(ctx, Filters{Limit: 2, Cursor: first.NextCursor})
	if e != nil {
		t.Fatal(e)
	}
	if len(second.Matches) != 1 || second.Matches[0].ID != "b2000000-0000-4000-8000-000000000001" || second.NextCursor != "" {
		t.Fatalf("second page = %+v", second)
	}
	if _, e = r.PublicList(ctx, Filters{Limit: 2, Cursor: "abc"}); !errors.Is(e, ErrInvalid) {
		t.Fatalf("garbage cursor error = %v", e)
	}
}

func seededDraft(t *testing.T, r *PostgresRepository, id, host string, start time.Time, mode JoinMode) Match {
	t.Helper()
	now := time.Now().UTC()
	m := Match{ID: id, HostID: host, Title: "Kèo", Description: "Mô tả", Venue: VenueSnapshot{ID: "10000000-0000-4000-8000-000000000001", Name: "Sân", Address: "Q1", Area: "Q1", TimeZone: "Asia/Ho_Chi_Minh"}, StartAt: start, EndAt: start.Add(time.Hour), Format: "DOUBLES", Style: "SOCIAL", Rules: "Fair play", MinLevel: 1, MaxLevel: 6, Capacity: 2, Currency: "VND", PaymentInstructionVersion: 1, CancellationPolicyVersion: "MVP-2026-10-D15", JoinMode: mode, CourtAttested: true, CourtAttestedAt: now, Status: StatusDraft, CreatedAt: now, UpdatedAt: now}
	if _, e := r.Create(context.Background(), m, testContact); e != nil {
		t.Fatal(e)
	}
	return m
}

func TestDetailVisibility(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	service, e := NewService(r, fakeEligibility{allowed: true}, fakeEligibility{allowed: true, level: 3}, fakeVenue{}, nil)
	if e != nil {
		t.Fatal(e)
	}
	host := "c1000000-0000-4000-8000-000000000001"
	mid := "c2000000-0000-4000-8000-000000000001"
	seededDraft(t, r, mid, host, time.Now().UTC().Add(24*time.Hour), JoinInstant)
	if _, e = service.Detail(ctx, "", mid); !errors.Is(e, ErrNotFound) {
		t.Fatalf("guest draft error=%v", e)
	}
	if _, e = service.Detail(ctx, "c3000000-0000-4000-8000-000000000001", mid); !errors.Is(e, ErrNotFound) {
		t.Fatalf("stranger draft error=%v", e)
	}
	if got, e := service.Detail(ctx, host, mid); e != nil || got.Status != StatusDraft {
		t.Fatalf("host draft=%+v error=%v", got, e)
	}
	if _, e = r.Publish(ctx, host, mid, time.Now().UTC()); e != nil {
		t.Fatal(e)
	}
	if _, e = service.CancelMatch(ctx, host, mid, "cancel-visible", "Sân đóng cửa"); e != nil {
		t.Fatal(e)
	}
	got, e := service.Detail(ctx, "", mid)
	if e != nil || got.Status != StatusCancelled {
		t.Fatalf("cancelled detail=%+v error=%v", got, e)
	}
}

func TestJoinFullMatchReturnsErrFull(t *testing.T) {
	r := integrationRepo(t)
	t0 := time.Now().UTC()
	mid := "c4000000-0000-4000-8000-000000000001"
	seededOpen(t, r, mid, "c5000000-0000-4000-8000-000000000001", t0.Add(24*time.Hour), t0.Add(25*time.Hour), 1)
	if _, e := r.Join(context.Background(), "c6000000-0000-4000-8000-000000000001", mid, "first", t0); e != nil {
		t.Fatal(e)
	}
	if _, e := r.Join(context.Background(), "c6000000-0000-4000-8000-000000000002", mid, "second", t0); !errors.Is(e, ErrFull) {
		t.Fatalf("second join error=%v", e)
	}
}

func TestApproveAfterStartIsRejected(t *testing.T) {
	r := integrationRepo(t)
	ctx := context.Background()
	t0 := time.Now().UTC()
	start := t0.Add(24 * time.Hour)
	host := "c7000000-0000-4000-8000-000000000001"
	mid := "c8000000-0000-4000-8000-000000000001"
	seededDraft(t, r, mid, host, start, JoinApproval)
	if _, e := r.Publish(ctx, host, mid, t0); e != nil {
		t.Fatal(e)
	}
	p, e := r.Join(ctx, "c9000000-0000-4000-8000-000000000001", mid, "request", t0)
	if e != nil || p.Status != ParticipationRequested {
		t.Fatalf("participation=%+v error=%v", p, e)
	}
	if _, e = r.Decide(ctx, host, mid, p.ID, "approve-late", ParticipationJoined, "", start.Add(time.Minute)); !errors.Is(e, ErrNotOpen) {
		t.Fatalf("late approve error=%v", e)
	}
	stored, e := r.Participation(ctx, p.ID)
	if e != nil || stored.Status != ParticipationRequested {
		t.Fatalf("stored=%+v error=%v", stored, e)
	}
}

// GET /reviews/mine drives whether the web offers the review form, so it must
// agree with SubmitReview at every stage and never show the roster to someone
// who did not attend.
func TestReviewEligibilityFollowsAttendanceCompletionAndWindow(t *testing.T) {
	ctx := context.Background()
	r := integrationRepo(t)
	start := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Microsecond)
	matchID := "b1000000-0000-4000-8000-000000000001"
	hostID := "b2000000-0000-4000-8000-000000000001"
	reviewer := "b3000000-0000-4000-8000-000000000001"
	teammate := "b3000000-0000-4000-8000-000000000002"
	absentee := "b3000000-0000-4000-8000-000000000003"
	seededOpen(t, r, matchID, hostID, start, start.Add(2*time.Hour), 4)
	parts := map[string]Participation{}
	for _, player := range []string{reviewer, teammate, absentee} {
		p, err := r.Join(ctx, player, matchID, "join-"+player, time.Now().UTC())
		if err != nil {
			t.Fatal(err)
		}
		parts[player] = p
	}
	for _, player := range []string{reviewer, teammate} {
		if _, err := r.RecordAttendance(ctx, hostID, parts[player].ID, "attend-"+player, ParticipationCheckedIn, "", start); err != nil {
			t.Fatal(err)
		}
	}
	reason := func(t *testing.T, got ReviewEligibility) string {
		t.Helper()
		if got.Reason == nil {
			return ""
		}
		return *got.Reason
	}

	before, err := r.ReviewEligibility(ctx, absentee, matchID, start.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if before.Reviewable || reason(t, before) != ReviewReasonNotAttended || len(before.Targets) != 0 {
		t.Fatalf("non-attendee before completion=%+v", before)
	}
	before, err = r.ReviewEligibility(ctx, reviewer, matchID, start.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if before.Reviewable || reason(t, before) != ReviewReasonNotCompleted || before.ClosesAt != nil || len(before.Targets) != 1 || before.Targets[0].PlayerID != teammate || before.Targets[0].Reviewed {
		t.Fatalf("attendee before completion=%+v", before)
	}

	completedAt := start.Add(26 * time.Hour)
	if n, completeErr := r.CompleteDueMatches(ctx, completedAt, 10); completeErr != nil || n != 1 {
		t.Fatalf("complete n=%d err=%v", n, completeErr)
	}
	open, err := r.ReviewEligibility(ctx, reviewer, matchID, completedAt.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if !open.Reviewable || open.Reason != nil || open.ClosesAt == nil || !open.ClosesAt.Equal(completedAt.Add(7*24*time.Hour)) || len(open.Targets) != 1 || open.Targets[0].PlayerID != teammate || open.Targets[0].Reviewed {
		t.Fatalf("attendee after completion=%+v", open)
	}
	absent, err := r.ReviewEligibility(ctx, absentee, matchID, completedAt.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if absent.Reviewable || reason(t, absent) != ReviewReasonNotAttended || len(absent.Targets) != 0 {
		t.Fatalf("UNKNOWN attendee after completion=%+v", absent)
	}

	review := Review{MatchID: matchID, ReviewerID: reviewer, TargetPlayerID: teammate, MatchQuality: 5, HostRating: 5, Tags: []string{"FRIENDLY"}, SkillFeedback: "AS_EXPECTED"}
	if _, err = r.SubmitReview(ctx, review, "review-teammate", completedAt.Add(2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	reviewed, err := r.ReviewEligibility(ctx, reviewer, matchID, completedAt.Add(3*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if !reviewed.Reviewable || len(reviewed.Targets) != 1 || !reviewed.Targets[0].Reviewed {
		t.Fatalf("after review=%+v", reviewed)
	}
	teammateView, err := r.ReviewEligibility(ctx, teammate, matchID, completedAt.Add(3*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if len(teammateView.Targets) != 1 || teammateView.Targets[0].PlayerID != reviewer || teammateView.Targets[0].Reviewed {
		t.Fatalf("a review by someone else must not mark the teammate's own target reviewed: %+v", teammateView)
	}

	closed, err := r.ReviewEligibility(ctx, reviewer, matchID, completedAt.Add(7*24*time.Hour+time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if closed.Reviewable || reason(t, closed) != ReviewReasonWindowClosed || len(closed.Targets) != 1 {
		t.Fatalf("after window=%+v", closed)
	}
	if _, err = r.ReviewEligibility(ctx, reviewer, "b1000000-0000-4000-8000-0000000000ff", completedAt); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown match err=%v", err)
	}
}
