package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"badmintonhub/internal/modules/communication"
	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/moderation"
	"badmintonhub/internal/modules/notifications"
	"badmintonhub/internal/modules/payments"
	"badmintonhub/internal/modules/players"
	"badmintonhub/internal/modules/recommendations"
	"badmintonhub/internal/modules/venues"
	"badmintonhub/internal/platform/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	if err := run(); err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "migration failed:", err)
		os.Exit(1)
	}
}

func run() error {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return fmt.Errorf("DATABASE_URL is required")
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return fmt.Errorf("initialize PostgreSQL: %w", err)
	}
	defer pool.Close()
	runner, err := migrations.NewRunner(pool, moduleCatalogs()...)
	if err != nil {
		return err
	}
	if err := runner.Up(ctx); err != nil {
		return err
	}
	_, _ = fmt.Fprintln(os.Stdout, "migrations applied")
	return nil
}

// moduleCatalogs lists every module's migrations; versions order them.
func moduleCatalogs() [][]migrations.Migration {
	return [][]migrations.Migration{
		identity.Migrations(),
		communication.Migrations(),
		players.Migrations(),
		recommendations.Migrations(),
		venues.Migrations(),
		matches.Migrations(),
		moderation.Migrations(),
		payments.Migrations(),
		notifications.Migrations(),
	}
}
