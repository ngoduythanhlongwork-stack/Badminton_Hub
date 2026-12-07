package notifications

import (
	"badmintonhub/internal/platform/migrations"
	"embed"
)

//go:embed migrations/*.sql
var migrationSQL embed.FS

func Migrations() []migrations.Migration {
	return []migrations.Migration{
		migrations.New(8, "notifications", "transactional_delivery", readSQL("migrations/0008_notifications.sql")),
		migrations.New(18, "notifications", "inbox_order", readSQL("migrations/0018_notifications_inbox_order.sql")),
	}
}

func readSQL(name string) string {
	body, err := migrationSQL.ReadFile(name)
	if err != nil {
		panic(err)
	}
	return string(body)
}

func Catalog() []migrations.Migration { return Migrations() }
