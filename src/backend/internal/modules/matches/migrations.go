package matches

import (
	"badmintonhub/internal/platform/migrations"
	"embed"
)

//go:embed migrations/*.sql
var migrationSQL embed.FS

func Migrations() []migrations.Migration {
	files := []struct {
		version int64
		name    string
		file    string
	}{
		{5, "matches_and_participation", "migrations/0005_matches.sql"},
		{6, "paid_holds_and_cancellation", "migrations/0006_paid_holds_and_cancellation.sql"},
		{9, "attendance_reviews", "migrations/0009_attendance_reviews.sql"},
		{14, "review_corrections", "migrations/0014_review_corrections.sql"},
		{20, "host_contact", "migrations/0020_host_contact.sql"},
		{23, "drop_payment_state", "migrations/0023_drop_payment_state.sql"},
	}
	result := make([]migrations.Migration, 0, len(files))
	for _, item := range files {
		body, err := migrationSQL.ReadFile(item.file)
		if err != nil {
			panic(err)
		}
		result = append(result, migrations.New(item.version, "matches", item.name, string(body)))
	}
	return result
}
func Catalog() []migrations.Migration { return Migrations() }
