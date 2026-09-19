package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/modelcontextprotocol/go-sdk/mcp"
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

	// CRITICAL: MCP stdio communicates over stdout, so all server logs MUST go to stderr!
	logger := logging.NewLogger(cfg.Logging.Level, cfg.Logging.Format, os.Stderr)
	slog.SetDefault(logger)

	logger.Info("starting VibeEasy MCP stdio server")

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
	srv := bootstrap.NewMCPServer(db, services, cfClient, nil)

	// 5. Stdio Transport execution
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	transport := &mcp.StdioTransport{}
	if err := srv.Run(ctx, transport); err != nil {
		logger.Error("MCP server terminated with error", "error", err)
		os.Exit(1)
	}

	logger.Info("MCP server stopped cleanly")
}
