package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/bootstrap"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/logging"
	"github.com/vibeeasy/platform/internal/platform/queue"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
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

	// 1. Platform components
	storage, err := artifacts.NewLocalStorage(".data/artifacts")
	if err != nil {
		logger.Error("failed to initialize artifact storage", "error", err)
		os.Exit(1)
	}

	var cfClient cloudflare.Client
	if cfg.Cloudflare.Enabled && cfg.Cloudflare.AccountID != "" && cfg.Cloudflare.APIToken != "" {
		cfClient = cloudflare.NewSDKClient(cfg.Cloudflare.APIToken, cfg.Cloudflare.AccountID)
	} else {
		cfClient = cloudflare.NewFakeClient()
	}

	gitProvider, err := bootstrap.ResolveGitProvider(cfg, logger)
	if err != nil {
		logger.Error("failed to resolve Git provider", "error", err)
		os.Exit(1)
	}

	sbRuntime, err := bootstrap.ResolveSandboxRuntime(cfg, logger)
	if err != nil {
		logger.Error("failed to resolve Sandbox runtime", "error", err)
		os.Exit(1)
	}

	services := bootstrap.NewServices(db, storage, nil, gitProvider, sbRuntime)
	devQueue := queue.NewDevQueue(db, "worker-main")

	engine, _ := bootstrap.NewWorkerEngine(bootstrap.WorkerConfig{
		DB:         db,
		Queue:      devQueue,
		Services:   services,
		Cloudflare: cfClient,
		Storage:    storage,
		ProbeClient: &http.Client{
			Timeout: 5 * time.Second,
		},
		Logger: logger,
	})

	if err := engine.Start(ctx); err != nil {
		logger.Error("worker engine error", "error", err)
		os.Exit(1)
	}

	logger.Info("worker service terminated gracefully")
}
