package bootstrap

import (
	"context"
	"errors"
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
	"github.com/vibeeasy/platform/internal/platform/config"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/queue"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/providers/github"
	"github.com/vibeeasy/platform/internal/repositories"
	"github.com/vibeeasy/platform/internal/sandbox"
	"github.com/vibeeasy/platform/internal/worker"
)

// ResolveGitProvider returns the configured GitHub client, or in development, an explicit in-memory double.
func ResolveGitProvider(cfg *config.Config, logger *slog.Logger) (repositories.GitProvider, error) {
	if cfg.GitHub.Enabled {
		return github.NewClient(github.Config{
			AppID:           cfg.GitHub.AppID,
			PrivateKey:      cfg.GitHub.PrivateKey,
			InstallationID:  cfg.GitHub.InstallationID,
			Token:           cfg.GitHub.Token,
			Organization:    cfg.GitHub.Organization,
			StarterTemplate: cfg.GitHub.StarterTemplate,
		}), nil
	}
	if cfg.IsProduction() {
		return nil, errors.New("GitHub integration is required in production")
	}
	if logger != nil {
		logger.Info("using in-memory fake Git provider for local development")
	}
	return repositories.NewFakeProvider(), nil
}

// ResolveSandboxRuntime returns the configured Cloudflare Sandbox bridge client, or in development, an explicit in-memory double.
func ResolveSandboxRuntime(cfg *config.Config, logger *slog.Logger) (sandbox.SandboxRuntime, error) {
	if cfg.Cloudflare.SandboxEnabled {
		return sandbox.NewBridgeClient(cfg.Cloudflare.SandboxBridgeURL, cfg.Cloudflare.SandboxBridgeToken), nil
	}
	if cfg.IsProduction() {
		return nil, errors.New("sandbox bridge is required in production")
	}
	if logger != nil {
		logger.Info("using in-memory fake sandbox runtime for local development")
	}
	return sandbox.NewFakeRuntime(), nil
}

// Services encapsulates the shared business services of the VibeEasy platform.
type Services struct {
	Apps         *apps.Service
	Repositories *repositories.Service
	Sandbox      *sandbox.Service
	Artifacts    *artifacts.Service
	Operations   *operations.Service
	Deployments  *deployments.Service
	OpsStore     *operations.Store
}

// NewServices instantiates all core domain services with their shared persistence dependencies.
func NewServices(
	db *bun.DB,
	storage artifacts.Storage,
	clk clock.Clock,
	gitProvider repositories.GitProvider,
	sbRuntime sandbox.SandboxRuntime,
) *Services {
	if clk == nil {
		clk = clock.New()
	}
	if gitProvider == nil {
		panic("gitProvider is required for bootstrap.NewServices")
	}
	if sbRuntime == nil {
		panic("sbRuntime is required for bootstrap.NewServices")
	}

	repoSvc := repositories.NewService(db, gitProvider)
	appsSvc := apps.NewService(db, repoSvc.AsProvisioner())
	sbSvc := sandbox.NewService(sbRuntime, appsSvc, repoSvc)
	artSvc := artifacts.NewService(db, storage, clk)
	opsStore := operations.NewStore(db)
	opsSvc := operations.NewService(db, opsStore)
	depSvc := deployments.NewService(db, artSvc, opsStore, clk)

	return &Services{
		Apps:         appsSvc,
		Repositories: repoSvc,
		Sandbox:      sbSvc,
		Artifacts:    artSvc,
		Operations:   opsSvc,
		Deployments:  depSvc,
		OpsStore:     opsStore,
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
	sandbox.NewHandler(services.Sandbox).RegisterRoutes(v1)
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

	engine.RegisterHandler(operations.TypeDeploySandbox, func(ctx context.Context, opID uuid.UUID, payload map[string]any, leaseOwner string, leaseGen int) error {
		p, err := deployments.ParseOperationPayload(payload)
		if err != nil {
			return err
		}
		ec := deployments.ExecutionContext{
			OperationID:     opID,
			DeploymentID:    p.DeploymentID,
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
		DB:           db,
		Apps:         services.Apps,
		Repositories: services.Repositories,
		Sandbox:      services.Sandbox,
		Artifacts:    services.Artifacts,
		Deployments:  services.Deployments,
		Operations:   services.Operations,
		Cloudflare:   cf,
		Actor:        actor,
	})
}
