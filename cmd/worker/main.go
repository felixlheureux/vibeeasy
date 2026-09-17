package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/logging"
	"github.com/vibeeasy/platform/internal/platform/queue"
	"github.com/vibeeasy/platform/internal/worker"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to load configuration: %v\n", err)
		os.Exit(1)
	}

	logger := logging.NewLogger(cfg.Logging.Level, cfg.Logging.Format, os.Stdout)
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	logger.Info("starting VibeEasy background worker service",
		"environment", cfg.Environment,
	)

	db, err := database.Connect(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	// In development, use DevQueue backed by PostgreSQL
	devQueue := queue.NewDevQueue(db, "worker-main")

	engine := worker.NewEngine(db, devQueue, logger)

	if err := engine.Start(ctx); err != nil {
		logger.Error("worker engine error", "error", err)
		os.Exit(1)
	}

	logger.Info("worker service terminated gracefully")
}
