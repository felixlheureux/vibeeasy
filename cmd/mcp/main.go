package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/deployments"
	mcpPlatform "github.com/vibeeasy/platform/internal/mcp"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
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
		cfClient = cloudflare.NewFakeClient()
	}

	// 3. Domain services
	appsSvc := apps.NewService(db)
	artSvc := artifacts.NewService(db, storage, clk)
	opsStore := operations.NewStore(db)
	opsSvc := operations.NewService(db, opsStore)
	depSvc := deployments.NewService(db, artSvc, opsStore, clk)

	// 4. MCP Server
	serverCfg := mcpPlatform.Config{
		DB:          db,
		Apps:        appsSvc,
		Artifacts:   artSvc,
		Deployments: depSvc,
		Operations:  opsSvc,
		Cloudflare:  cfClient,
	}
	srv := mcpPlatform.NewServer(serverCfg)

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
