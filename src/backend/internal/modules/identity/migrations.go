package identity

import (
	"embed"

	"badmintonhub/internal/platform/migrations"
)

//go:embed migrations/*.sql
var migrationFiles embed.FS

// Migrations returns Identity's globally allocated, forward-only migrations.
func Migrations() []migrations.Migration {
	files := []struct {
		version int64
		name    string
		file    string
	}{
		{2, "identity_foundation", "migrations/0002_identity.sql"},
		{16, "action_attempts", "migrations/0016_action_attempts.sql"},
	}
	result := make([]migrations.Migration, 0, len(files))
	for _, item := range files {
		sql, err := migrationFiles.ReadFile(item.file)
		if err != nil {
			panic(err)
		}
		result = append(result, migrations.New(item.version, "identity", item.name, string(sql)))
	}
	return result
}

// Catalog is an alias for composition roots that call module manifests catalogs.
func Catalog() []migrations.Migration { return Migrations() }
