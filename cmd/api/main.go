package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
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
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load configuration", "error", err)
		os.Exit(1)
	}

	logger := logging.NewLogger(cfg.Logging.Level, cfg.Logging.Format, os.Stdout)
	slog.SetDefault(logger)

	logger.Info("starting VibeEasy API control plane",
		slog.String("environment", cfg.Environment),
		slog.Int("port", cfg.Port),
	)

	// 1. Connect to PostgreSQL
	db, err := database.Connect(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to PostgreSQL", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	// 2. Platform components
	storage, err := artifacts.NewLocalStorage(".data/artifacts")
	if err != nil {
		logger.Error("failed to initialize artifact storage", "error", err)
		os.Exit(1)
	}

	var cfClient cloudflare.Client
	if cfg.Cloudflare.Enabled && cfg.Cloudflare.AccountID != "" && cfg.Cloudflare.APIToken != "" {
		cfClient = cloudflare.NewSDKClient(cfg.Cloudflare.APIToken, cfg.Cloudflare.AccountID)
	} else {
		logger.Info("using fake in-memory Cloudflare client for local development")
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

	// 3. Centralized bootstrap
	services := bootstrap.NewServices(db, storage, nil, gitProvider, sbRuntime)
	srv := bootstrap.NewAPIServer(services, bootstrap.APIConfig{
		Port:       cfg.Port,
		IsDev:      cfg.Environment == config.EnvDevelopment,
		Cloudflare: cfClient,
	})

	// 5. Graceful shutdown
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		host := ""
		if cfg.Environment == config.EnvDevelopment {
			host = "127.0.0.1"
		}
		addr := fmt.Sprintf("%s:%d", host, cfg.Port)
		logger.Info("HTTP server listening", slog.String("addr", addr))
		if err := srv.Start(addr); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("HTTP server error", "error", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	logger.Info("shutting down HTTP server...")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("error during server shutdown", "error", err)
	}

	logger.Info("HTTP server stopped gracefully")
}
