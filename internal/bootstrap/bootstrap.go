package bootstrap

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/deployments"
	mcpPlatform "github.com/vibeeasy/platform/internal/mcp"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/queue"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/source"
	"github.com/vibeeasy/platform/internal/worker"
)

// Services encapsulates the shared business services of the VibeEasy platform.
type Services struct {
	Apps        *apps.Service
	Source      *source.Service
	Artifacts   *artifacts.Service
	Operations  *operations.Service
	Deployments *deployments.Service
	OpsStore    *operations.Store
}

// NewServices instantiates all core domain services with their shared persistence dependencies.
func NewServices(db *bun.DB, storage artifacts.Storage, clk clock.Clock) *Services {
	if clk == nil {
		clk = clock.New()
	}

	appsSvc := apps.NewService(db)
	sourceSvc := source.NewService(db, nil, appsSvc, nil)
	artSvc := artifacts.NewService(db, storage, clk)
	opsStore := operations.NewStore(db)
	opsSvc := operations.NewService(db, opsStore)
	depSvc := deployments.NewService(db, artSvc, opsStore, clk)

	return &Services{
		Apps:        appsSvc,
		Source:      sourceSvc,
		Artifacts:   artSvc,
		Operations:  opsSvc,
		Deployments: depSvc,
		OpsStore:    opsStore,
	}
}

// APIConfig specifies configuration for the HTTP API control-plane server.
type APIConfig struct {
	Port       int
	IsDev      bool
	Cloudflare cloudflare.Client
}

// NewAPIServer constructs the Echo HTTP server with all middleware and routes registered.
func NewAPIServer(services *Services, cfg APIConfig) *platformHTTP.Server {
	if cfg.Cloudflare != nil {
		services.Apps.SetLogSearcher(cfg.Cloudflare)
	}

	srv := platformHTTP.NewServer(platformHTTP.Config{
		Port:  cfg.Port,
		IsDev: cfg.IsDev,
	})
	v1 := srv.V1Group()

	apps.NewHandler(services.Apps).RegisterRoutes(v1)
	source.NewHandler(services.Source).RegisterRoutes(v1)
	artifacts.NewHandler(services.Artifacts).RegisterRoutes(v1)
	deployments.NewHandler(services.Deployments).RegisterRoutes(v1)
	operations.NewHandler(services.Operations).RegisterRoutes(v1)
	cloudflare.NewLogsHandler(cfg.Cloudflare, services.Apps).RegisterRoutes(v1)

	return srv
}

// WorkerConfig specifies configuration for the asynchronous background worker engine.
type WorkerConfig struct {
	DB          *bun.DB
	Queue       queue.Queue
	Services    *Services
	Cloudflare  cloudflare.Client
	Storage     artifacts.Storage
	ProbeClient *http.Client
	Logger      *slog.Logger
}

// NewWorkerEngine constructs the background worker engine with all workflow handlers registered.
func NewWorkerEngine(cfg WorkerConfig) (*worker.Engine, *deployments.WorkflowEngine) {
	engine := worker.NewEngine(cfg.DB, cfg.Queue, cfg.Logger)
	wfEngine := deployments.NewWorkflowEngine(cfg.DB, cfg.Services.OpsStore, cfg.Cloudflare, cfg.Storage, cfg.ProbeClient)

	engine.RegisterHandler("deploy_sandbox", func(ctx context.Context, opID uuid.UUID, payload map[string]any, leaseOwner string, leaseGen int) error {
		depIDStr, _ := payload["deployment_id"].(string)
		depID, err := uuid.Parse(depIDStr)
		if err != nil {
			return fmt.Errorf("parse deployment_id from payload: %w", err)
		}
		ec := deployments.ExecutionContext{
			OperationID:     opID,
			DeploymentID:    depID,
			LeaseOwner:      leaseOwner,
			LeaseGeneration: leaseGen,
		}
		return wfEngine.Execute(ctx, ec)
	})

	return engine, wfEngine
}

// NewMCPServer constructs the agent-facing MCP server with all domain tools registered.
func NewMCPServer(db *bun.DB, services *Services, cf cloudflare.Client, actor *identity.Actor) *mcpPlatform.Server {
	if cf != nil {
		services.Apps.SetLogSearcher(cf)
	}

	return mcpPlatform.NewServer(mcpPlatform.Config{
		DB:          db,
		Apps:        services.Apps,
		Source:      services.Source,
		Artifacts:   services.Artifacts,
		Deployments: services.Deployments,
		Operations:  services.Operations,
		Cloudflare:  cf,
		Actor:       actor,
	})
}
