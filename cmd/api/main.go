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

	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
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
	clk := clock.New()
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

	// 3. Domain services
	appsSvc := apps.NewService(db)
	artSvc := artifacts.NewService(db, storage, clk)
	opsStore := operations.NewStore(db)
	opsSvc := operations.NewService(db, opsStore)
	depSvc := deployments.NewService(db, artSvc, opsStore, clk)

	// 4. HTTP Server
	serverCfg := platformHTTP.Config{
		Port:  cfg.Port,
		IsDev: cfg.Environment == config.EnvDevelopment,
	}
	srv := platformHTTP.NewServer(serverCfg)
	v1 := srv.V1Group()

	// Register domain routes
	apps.NewHandler(appsSvc).RegisterRoutes(v1)
	artifacts.NewHandler(artSvc).RegisterRoutes(v1)
	deployments.NewHandler(depSvc).RegisterRoutes(v1)
	operations.NewHandler(opsSvc).RegisterRoutes(v1)
	cloudflare.NewLogsHandler(cfClient, appsSvc).RegisterRoutes(v1)

	// 5. Graceful shutdown
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		addr := fmt.Sprintf(":%d", cfg.Port)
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
