package payments

import (
	"badmintonhub/internal/platform/migrations"
	"embed"
)

//go:embed migrations/*.sql
var migrationSQL embed.FS

func Migrations() []migrations.Migration {
	files := []struct {
		version    int64
		name, path string
	}{
		{7, "direct_transfer_lifecycle", "migrations/0007_payments.sql"},
		{22, "drop_payments", "migrations/0022_drop_payments.sql"},
	}
	result := make([]migrations.Migration, 0, len(files))
	for _, file := range files {
		body, err := migrationSQL.ReadFile(file.path)
		if err != nil {
			panic(err)
		}
		result = append(result, migrations.New(file.version, "payments", file.name, string(body)))
	}
	return result
}

func Catalog() []migrations.Migration { return Migrations() }
