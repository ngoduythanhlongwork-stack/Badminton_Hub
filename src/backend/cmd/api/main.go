package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/netip"
	"os"
	"os/signal"
	"syscall"
	"time"

	"badmintonhub/internal/config"
	"badmintonhub/internal/httpapi"
	"badmintonhub/internal/platform/connections"
	"badmintonhub/internal/platform/metrics"
	"badmintonhub/internal/platform/outbox"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil {
		logger.Error("API stopped", "error", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) (runErr error) {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	clients, err := connections.Open(ctx, cfg)
	if err != nil {
		return err
	}
	defer clients.Close()
	pingCtx, cancelPing := context.WithTimeout(ctx, cfg.DependencyTimeout)
	if err := clients.PingRedis(pingCtx); err != nil {
		logger.Warn("Redis unavailable; continuing without cache")
	} else {
		logger.Info("Redis connected")
	}
	cancelPing()
	logger.Info("PostgreSQL connected")
	if warnMissingTrustedProxies(cfg.Environment, cfg.TrustedProxies) {
		logger.Warn("TRUSTED_PROXY_CIDRS is empty: every client behind a proxy or the web BFF will share one rate-limit bucket")
	}
	r1, err := composeR1(clients.Postgres, cfg, logger)
	if err != nil {
		return fmt.Errorf("compose R1 modules: %w", err)
	}
	httpMetrics := &metrics.HTTP{Extra: outboxMetrics(clients.Postgres)}
	server := &http.Server{
		Addr: cfg.HTTPAddr,
		Handler: httpapi.NewHandlerWithOptions(httpapi.Options{
			Readiness: httpapi.Readiness{Postgres: clients.Postgres.Ping, Redis: clients.PingRedis, Timeout: cfg.DependencyTimeout},
			Logger:    logger,
			Register:  r1.routes.Register,
			Metrics:   httpMetrics,
		}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	result := make(chan error, 1)
	go func() { result <- server.ListenAndServe() }()
	// 20 attempts give about 58 minutes of default backoff (ADR-016), so a relay
	// outage or a credential fix at first deploy does not dead-letter mail.
	worker := startWorker(ctx, outbox.Worker{Pool: clients.Postgres, Handlers: r1.handlers, Logger: logger, MaxAttempts: 20})
	maintenance := startMaintenance(ctx, r1.maintenance, logger)
	defer func() {
		if err := worker.Stop(10 * time.Second); err != nil {
			if runErr == nil {
				runErr = err
			} else if !errors.Is(runErr, err) {
				logger.Error("Outbox worker did not stop cleanly", "error", err)
			}
		}
	}()
	defer func() {
		if err := maintenance.Stop(10 * time.Second); err != nil && runErr == nil {
			runErr = err
		}
	}()
	logger.Info("API starting", "address", cfg.HTTPAddr)
	select {
	case err := <-result:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-worker.done:
		if ctx.Err() != nil {
			return shutdownServer(server, result, logger)
		}
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		shutdownErr := server.Shutdown(shutdownCtx)
		cancel()
		if shutdownErr != nil {
			_ = server.Close()
			logger.Error("HTTP shutdown after worker termination failed", "error", shutdownErr)
		}
		<-result
		if worker.err != nil {
			return fmt.Errorf("outbox worker stopped unexpectedly: %w", worker.err)
		}
		return errors.New("outbox worker stopped unexpectedly")
	case <-maintenance.done:
		if ctx.Err() != nil {
			return shutdownServer(server, result, logger)
		}
		return errors.New("maintenance worker stopped unexpectedly")
	case <-ctx.Done():
		return shutdownServer(server, result, logger)
	}
}

// warnMissingTrustedProxies reports whether startup should warn that client IPs
// cannot be resolved behind a proxy. A production deployment without a proxy is
// legitimate, so this only warns and never fails startup (ADR-019).
func warnMissingTrustedProxies(environment string, proxies []netip.Prefix) bool {
	return environment == "production" && len(proxies) == 0
}

// outboxMetrics writes the outbox backlog gauges. A failed or slow query omits
// the gauges rather than reporting misleading zeros.
func outboxMetrics(pool *pgxpool.Pool) func(io.Writer) {
	return func(w io.Writer) {
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		stats, err := outbox.ReadStats(ctx, pool, time.Now().UTC())
		if err != nil {
			return
		}
		_, _ = fmt.Fprintf(w, "# HELP badminton_outbox_pending Outbox messages waiting for delivery.\n# TYPE badminton_outbox_pending gauge\nbadminton_outbox_pending %d\n", stats.Pending)
		_, _ = fmt.Fprintf(w, "# HELP badminton_outbox_dead Outbox messages dead-lettered after exhausting attempts.\n# TYPE badminton_outbox_dead gauge\nbadminton_outbox_dead %d\n", stats.Dead)
		_, _ = fmt.Fprintf(w, "# HELP badminton_outbox_oldest_pending_seconds Age of the oldest due pending outbox message.\n# TYPE badminton_outbox_oldest_pending_seconds gauge\nbadminton_outbox_oldest_pending_seconds %.0f\n", stats.OldestPendingSeconds)
	}
}

func startMaintenance(parent context.Context, runOnce func(context.Context) error, logger *slog.Logger) *managedWorker {
	ctx, cancel := context.WithCancel(parent)
	managed := &managedWorker{cancel: cancel, done: make(chan struct{})}
	go func() {
		defer close(managed.done)
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for {
			if err := runOnce(ctx); err != nil && !errors.Is(err, context.Canceled) {
				logger.Warn("R2 maintenance pass failed", "error", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
	return managed
}

type managedWorker struct {
	cancel context.CancelFunc
	done   chan struct{}
	err    error
}

func startWorker(parent context.Context, worker outbox.Worker) *managedWorker {
	ctx, cancel := context.WithCancel(parent)
	managed := &managedWorker{cancel: cancel, done: make(chan struct{})}
	go func() {
		managed.err = worker.Run(ctx)
		close(managed.done)
	}()
	return managed
}

func (w *managedWorker) Stop(timeout time.Duration) error {
	w.cancel()
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-w.done:
		return w.err
	case <-timer.C:
		return errors.New("timed out waiting for outbox worker shutdown")
	}
}

func shutdownServer(server *http.Server, result <-chan error, logger *slog.Logger) error {
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		_ = server.Close()
		return err
	}
	err := <-result
	if !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	logger.Info("API stopped gracefully")
	return nil
}
