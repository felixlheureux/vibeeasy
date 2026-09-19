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
	"github.com/vibeeasy/platform/internal/previews"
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

	var prvRuntime previews.PreviewRuntime
	if cfg.Cloudflare.PreviewRuntimeEnabled && cfg.Cloudflare.SandboxBridgeURL != "" {
		bridgeClient := cloudflare.NewBridgeClient(cfg.Cloudflare.SandboxBridgeURL, cfg.Cloudflare.SandboxBridgeToken, nil)
		prvRuntime = cloudflare.NewPreviewRuntime(bridgeClient, logger)
		logger.Info("using real Cloudflare Sandbox preview runtime", "bridge_url", cfg.Cloudflare.SandboxBridgeURL)
	} else {
		prvRuntime = previews.NewFakeRuntime()
		logger.Info("using in-memory FakeRuntime for preview execution")
	}

	services := bootstrap.NewServices(db, storage, nil)
	devQueue := queue.NewDevQueue(db, "worker-main")

	engine, _, _ := bootstrap.NewWorkerEngine(bootstrap.WorkerConfig{
		DB:             db,
		Queue:          devQueue,
		Services:       services,
		Cloudflare:     cfClient,
		Storage:        storage,
		PreviewRuntime: prvRuntime,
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
