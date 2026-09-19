package mcp

import (
	"context"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/repositories"
	"github.com/vibeeasy/platform/internal/sandbox"
)

// Server coordinates MCP tools and connects to domain services.
type Server struct {
	mcpServer *mcp.Server
	db        *bun.DB
	appsSvc   *apps.Service
	repoSvc   *repositories.Service
	sbSvc     *sandbox.Service
	artSvc    *artifacts.Service
	depSvc    *deployments.Service
	opsSvc    *operations.Service
	cfClient  cloudflare.Client
	actor     identity.Actor
}

// Config holds dependencies and actor identity for the MCP server.
type Config struct {
	DB           *bun.DB
	Apps         *apps.Service
	Repositories *repositories.Service
	Sandbox      *sandbox.Service
	Artifacts    *artifacts.Service
	Deployments  *deployments.Service
	Operations   *operations.Service
	Cloudflare   cloudflare.Client
	Actor        *identity.Actor
}

// NewServer initializes the MCP server and registers all domain tools.
func NewServer(cfg Config) *Server {
	impl := &mcp.Implementation{
		Name:    "vibeeasy",
		Title:   "VibeEasy Platform Control Plane",
		Version: "0.2.0",
	}

	mcpSrv := mcp.NewServer(impl, nil)

	actor := identity.Actor{
		ID:          identity.DevAgentID,
		Type:        identity.ActorTypeAgent,
		WorkspaceID: identity.DevWorkspaceID,
		Email:       "agent@vibeeasy.local",
		Role:        "admin",
	}
	if cfg.Actor != nil {
		actor = *cfg.Actor
	}

	sbSvc := cfg.Sandbox
	if sbSvc == nil {
		sbSvc = sandbox.NewService(nil)
	}

	s := &Server{
		mcpServer: mcpSrv,
		db:        cfg.DB,
		appsSvc:   cfg.Apps,
		repoSvc:   cfg.Repositories,
		sbSvc:     sbSvc,
		artSvc:    cfg.Artifacts,
		depSvc:    cfg.Deployments,
		opsSvc:    cfg.Operations,
		cfClient:  cfg.Cloudflare,
		actor:     actor,
	}

	s.registerAppTools()
	s.registerWorkspaceTools()
	s.registerProductionTools()
	s.registerOperationTools()
	s.registerLogTools()

	return s
}

// Run executes the MCP server over the provided transport until context cancel.
func (s *Server) Run(ctx context.Context, transport mcp.Transport) error {
	return s.mcpServer.Run(ctx, transport)
}

// MCPServer returns the underlying official SDK server instance.
func (s *Server) MCPServer() *mcp.Server {
	return s.mcpServer
}
