//go:build integration

package main

import (
	"context"
	"fmt"
	"math"
	"strings"
	"testing"

	"badmintonhub/internal/platform/migrations"
	"badmintonhub/internal/platform/testdb"
	"github.com/jackc/pgx/v5/pgxpool"
)

// lastPaymentVersion is the last version that still knew deposits, holds and
// the payments tables (D-33 removed them).
const lastPaymentVersion = 20

func migrateUpTo(t *testing.T, pool *pgxpool.Pool, version int64) error {
	t.Helper()
	var catalogs [][]migrations.Migration
	for _, catalog := range moduleCatalogs() {
		var kept []migrations.Migration
		for _, migration := range catalog {
			if migration.Version <= version {
				kept = append(kept, migration)
			}
		}
		catalogs = append(catalogs, kept)
	}
	runner, err := migrations.NewRunner(pool, catalogs...)
	if err != nil {
		t.Fatal(err)
	}
	return runner.Up(context.Background())
}

func exec(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
}

func tableExists(t *testing.T, pool *pgxpool.Pool, name string) bool {
	t.Helper()
	var exists bool
	if err := pool.QueryRow(context.Background(), `SELECT to_regclass($1) IS NOT NULL`, name).Scan(&exists); err != nil {
		t.Fatal(err)
	}
	return exists
}

const (
	obligationID = "a0000000-0000-4000-8000-000000000001"
	reportID     = "a0000000-0000-4000-8000-000000000002"
	anyID        = "a0000000-0000-4000-8000-000000000003"
	obligation   = `INSERT INTO payments.obligations(id,participation_id,match_id,payer_id,payee_id,purpose,amount_minor,currency,status,due_at,instruction_recipient,instruction_text,instruction_version,policy_version,source_event_id,created_at,updated_at) VALUES('` + obligationID + `','` + anyID + `','` + anyID + `','` + anyID + `','` + anyID + `','MATCH_DEPOSIT',30000,'VND','OPEN',now(),'Host','CK',1,'v1','e1',now(),now())`
	report       = `INSERT INTO payments.transfer_reports(id,obligation_id,reporter_id,amount_minor,claimed_at,reference,status,created_at,updated_at) VALUES('` + reportID + `','` + obligationID + `','` + anyID + `',30000,now(),'FT1','SUBMITTED',now(),now())`
	receipt      = `INSERT INTO payments.receipts(id,obligation_id,transfer_report_id,acknowledged_by,amount_minor,state,source,recorded_at) VALUES('` + anyID + `','` + obligationID + `','` + reportID + `','` + anyID + `',30000,'RECORDED','HOST',now())`
	refund       = `INSERT INTO payments.refunds(id,participation_id,match_id,payer_id,payee_id,source_event_id,source_kind,policy_version,amount_minor,currency,status,due_at,created_at,updated_at) VALUES('` + anyID + `','` + anyID + `','` + anyID + `','` + anyID + `','` + anyID + `','e2','CANCELLATION','v1',30000,'VND','DUE',now(),now(),now())`
	paymentCase  = `INSERT INTO moderation.cases(id,subject_type,subject_id,reporter_id,reason,description,created_at,updated_at) VALUES('` + anyID + `','PAYMENT','` + anyID + `','` + anyID + `','FRAUD','x',now(),now())`
)

// Records of real money have a retention rule (D-24): dropping them is a
// person's decision, so the migration stops, and it stops before anything the
// old API still needs has gone.
func TestDroppingPaymentsRefusesWhenMoneyRecordsExist(t *testing.T) {
	for name, tc := range map[string]struct {
		rows []string
		want string
	}{
		"transfer report": {[]string{obligation, report}, "payments holds money records"},
		"receipt":         {[]string{obligation, report, receipt}, "payments holds money records"},
		"refund":          {[]string{refund}, "payments holds money records"},
		"moderation case": {[]string{paymentCase}, "moderation still has cases about payments"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			pool := testdb.Open(t)
			if err := migrateUpTo(t, pool, lastPaymentVersion); err != nil {
				t.Fatal(err)
			}
			for _, row := range tc.rows {
				exec(t, pool, row)
			}
			err := migrateUpTo(t, pool, math.MaxInt64)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error=%v, want %q", err, tc.want)
			}
			if !tableExists(t, pool, "payments.obligations") || !tableExists(t, pool, "matches.holds") {
				t.Fatal("a refused migration dropped payment tables")
			}
		})
	}
}

// An obligation alone is a price nobody has paid: nothing to keep.
func TestDroppingPaymentsRemovesTheSchemaAndSubject(t *testing.T) {
	pool := testdb.Open(t)
	if err := migrateUpTo(t, pool, lastPaymentVersion); err != nil {
		t.Fatal(err)
	}
	exec(t, pool, obligation)
	if err := migrateUpTo(t, pool, math.MaxInt64); err != nil {
		t.Fatal(err)
	}
	var schemas int
	if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM pg_namespace WHERE nspname='payments'`).Scan(&schemas); err != nil || schemas != 0 {
		t.Fatalf("payments schemas=%d error=%v", schemas, err)
	}
	if _, err := pool.Exec(context.Background(), paymentCase); err == nil {
		t.Fatal("a case about a payment was still accepted")
	}
	exec(t, pool, strings.Replace(paymentCase, "'PAYMENT'", "'REVIEW'", 1))
}

// Whoever was still paying, or ran out of time to, has no place; a match that
// was full because of them takes requests again.
func TestDroppingDepositsFreesPlacesHeldForAPayment(t *testing.T) {
	pool := testdb.Open(t)
	if err := migrateUpTo(t, pool, lastPaymentVersion); err != nil {
		t.Fatal(err)
	}
	const held, full = "b0000000-0000-4000-8000-000000000001", "b0000000-0000-4000-8000-000000000002"
	for _, id := range []string{held, full} {
		exec(t, pool, `INSERT INTO matches.matches(id,host_id,title,description,venue_id,venue_name,venue_address,venue_area,venue_time_zone,start_at,end_at,format,style,rules,min_level,max_level,capacity,fee_minor,deposit_minor,payment_recipient,payment_instructions,currency,join_mode,host_plays,court_attested,court_attested_at,status,created_at,updated_at)
			VALUES($1,$1,'Kèo','x',$1,'Sân','Q1','Q1','Asia/Ho_Chi_Minh',now()+interval '1 day',now()+interval '25 hours','DOUBLES','SOCIAL','x',1,6,2,80000,30000,'Host','CK','VND','INSTANT',false,true,now(),'FULL',now(),now())`, id)
	}
	seat := func(n int, match, status string) {
		id := fmt.Sprintf("c0000000-0000-4000-8000-%012d", n)
		exec(t, pool, `INSERT INTO matches.participations(id,match_id,player_id,status,start_at,end_at,created_at,updated_at) VALUES($1,$2,$1,$3,now()+interval '1 day',now()+interval '25 hours',now(),now())`, id, match, status)
		if status == "AWAITING_PAYMENT" {
			exec(t, pool, `INSERT INTO matches.holds(id,participation_id,match_id,player_id,status,expires_at,created_at,updated_at) VALUES($1,$1,$2,$1,'HELD',now()+interval '30 minutes',now(),now())`, id, match)
		}
	}
	seat(1, held, "JOINED")
	seat(2, held, "AWAITING_PAYMENT")
	seat(3, held, "EXPIRED")
	seat(4, full, "JOINED")
	seat(5, full, "CHECKED_IN")
	// 6 withdrew a request that was never answered, 7 withdrew after joining.
	const auditID = "b0000000-0000-4000-8000-000000000003"
	seat(6, held, "CANCELLED")
	seat(7, held, "CANCELLED")
	exec(t, pool, `INSERT INTO matches.cancellation_audit(id,match_id,participation_id,actor_id,cause,reason,refund_outcome,policy_version,occurred_at) VALUES($1,$2,$3,$3,'PLAYER_WITHDRAWAL','Bận','NONE','v1',now())`, auditID, held, "c0000000-0000-4000-8000-000000000007")
	if err := migrateUpTo(t, pool, math.MaxInt64); err != nil {
		t.Fatal(err)
	}

	read := func(sql string, args ...any) (got string) {
		t.Helper()
		if err := pool.QueryRow(context.Background(), sql, args...).Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}
	if got := read(`SELECT string_agg(status||':'||decision_reason,',' ORDER BY id) FROM matches.participations`); got != "JOINED:,CANCELLED:Kèo không còn thu cọc,CANCELLED:Kèo không còn thu cọc,JOINED:,CHECKED_IN:,CANCELLED:,CANCELLED:" {
		t.Errorf("participations=%s", got)
	}
	// Only people who had a place may read the match room later (D-21).
	if got := read(`SELECT string_agg(right(id::text,1),',' ORDER BY id) FROM matches.participations WHERE joined_at IS NOT NULL`); got != "1,4,5,7" {
		t.Errorf("participations that had a place=%s, want 1,4,5,7", got)
	}
	if got := read(`SELECT status FROM matches.matches WHERE id=$1`, held); got != "OPEN" {
		t.Errorf("match with a freed place=%s, want OPEN", got)
	}
	if got := read(`SELECT status FROM matches.matches WHERE id=$1`, full); got != "FULL" {
		t.Errorf("match still full=%s, want FULL", got)
	}
	if tableExists(t, pool, "matches.holds") {
		t.Error("matches.holds still exists")
	}
	if got := read(`SELECT count(*)::text FROM information_schema.columns WHERE table_schema='matches' AND (column_name LIKE 'payment%' OR column_name IN('deposit_minor','refund_outcome'))`); got != "0" {
		t.Errorf("payment columns left=%s", got)
	}
	if _, err := pool.Exec(context.Background(), `UPDATE matches.participations SET status='AWAITING_PAYMENT'`); err == nil {
		t.Error("AWAITING_PAYMENT was still accepted")
	}
}
