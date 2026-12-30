//go:build integration

package main

import (
	"context"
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
			err := migrateUpTo(t, pool, 1<<62)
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
	if err := migrateUpTo(t, pool, 1<<62); err != nil {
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
