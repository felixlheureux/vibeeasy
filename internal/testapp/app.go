package testapp

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/bootstrap"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/queue"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/repositories"
	"github.com/vibeeasy/platform/internal/sandbox"
	"github.com/vibeeasy/platform/internal/worker"
)

// App encapsulates the running test control-plane application and worker runtime.
type App struct {
	DB             *bun.DB
	DBURL          string
	Server         *httptest.Server
	Apps           *apps.Service
	Repositories   *repositories.Service
	Sandbox        *sandbox.Service
	Artifacts      *artifacts.Service
	Deployments    *deployments.Service
	Operations     *operations.Service
	SandboxRuntime *sandbox.FakeRuntime
	Cloudflare     *cloudflare.FakeClient
	Storage        artifacts.Storage
	StorageDir     string
	Queue          *queue.DevQueue
	Worker         *worker.Engine
	WorkflowEngine *deployments.WorkflowEngine
	Clock          *clock.MockClock

	workerCtx    context.Context
	workerCancel context.CancelFunc
	workerWG     sync.WaitGroup
	dbCleanup    func()
	drained      bool
	mu           sync.Mutex
}

// AppOption configures optional customizations during test app instantiation.
type AppOption func(*appOptions)

type appOptions struct {
	sandboxRuntime sandbox.SandboxRuntime
	gitProvider    repositories.GitProvider
}

// WithSandboxRuntime overrides the default FakeRuntime with a custom sandbox runtime implementation.
func WithSandboxRuntime(rt sandbox.SandboxRuntime) AppOption {
	return func(o *appOptions) {
		o.sandboxRuntime = rt
	}
}

// WithGitProvider overrides the default FakeGitProvider with a custom Git provider implementation.
func WithGitProvider(gp repositories.GitProvider) AppOption {
	return func(o *appOptions) {
		o.gitProvider = gp
	}
}

// NewApp bootstraps a full, isolated VibeEasy application using a cloned test database.
func NewApp(ctx context.Context, harness *PostgresHarness, opts ...AppOption) (*App, error) {
	opt := &appOptions{}
	for _, o := range opts {
		o(opt)
	}
	// 1. Create isolated test database from template
	db, dbURL, dbCleanup, err := harness.NewTestDatabase(ctx)
	if err != nil {
		return nil, fmt.Errorf("create test database: %w", err)
	}

	// 2. Seed development workspace and admin user
	if err := database.SeedDevData(ctx, db); err != nil {
		dbCleanup()
		return nil, fmt.Errorf("seed dev data: %w", err)
	}

	// 3. Artifact storage in temp dir
	storageDir, err := os.MkdirTemp("", "testapp-artifacts-*")
	if err != nil {
		dbCleanup()
		return nil, fmt.Errorf("create artifact storage dir: %w", err)
	}
	storage, err := artifacts.NewLocalStorage(storageDir)
	if err != nil {
		_ = os.RemoveAll(storageDir)
		dbCleanup()
		return nil, fmt.Errorf("initialize artifact storage: %w", err)
	}

	// 4. Platform primitives
	clk := clock.NewMock(time.Now().UTC())
	cfFake := cloudflare.NewFakeClient()
	devQueue := queue.NewDevQueue(db, "test-worker-"+uuid.New().String()[:8])
	logger := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelWarn}))

	sbRuntime := opt.sandboxRuntime
	var fakeSB *sandbox.FakeRuntime
	if sbRuntime == nil {
		fakeSB = sandbox.NewFakeRuntime()
		sbRuntime = fakeSB
	} else if f, ok := sbRuntime.(*sandbox.FakeRuntime); ok {
		fakeSB = f
	}
	gitProvider := opt.gitProvider
	if gitProvider == nil {
		gitProvider = repositories.NewFakeProvider()
	}

	// 5. Centralized bootstrap
	services := bootstrap.NewServices(db, storage, clk, gitProvider, sbRuntime)
	srv := bootstrap.NewAPIServer(services, bootstrap.APIConfig{
		Port:       0,
		IsDev:      true,
		Cloudflare: cfFake,
	})
	ts := httptest.NewServer(srv.Echo)

	probeClient := newMockProbeClient()

	workerEngine, wfEngine := bootstrap.NewWorkerEngine(bootstrap.WorkerConfig{
		DB:          db,
		Queue:       devQueue,
		Services:    services,
		Cloudflare:  cfFake,
		Storage:     storage,
		ProbeClient: probeClient,
		Logger:      logger,
	})

	workerCtx, workerCancel := context.WithCancel(context.Background())

	app := &App{
		DB:             db,
		DBURL:          dbURL,
		Server:         ts,
		Apps:           services.Apps,
		Repositories:   services.Repositories,
		Sandbox:        services.Sandbox,
		Artifacts:      services.Artifacts,
		Deployments:    services.Deployments,
		Operations:     services.Operations,
		SandboxRuntime: fakeSB,
		Cloudflare:     cfFake,
		Storage:        storage,
		StorageDir:     storageDir,
		Queue:          devQueue,
		Worker:         workerEngine,
		WorkflowEngine: wfEngine,
		Clock:          clk,
		workerCtx:      workerCtx,
		workerCancel:   workerCancel,
		dbCleanup:      dbCleanup,
	}

	// Start background worker engine
	app.workerWG.Add(1)
	go func() {
		defer app.workerWG.Done()
		_ = workerEngine.Start(workerCtx)
	}()

	return app, nil
}

// ClientAs returns an authenticated TestClient for the given actor.
func (a *App) ClientAs(actor identity.Actor) *TestClient {
	return NewTestClient(a.Server.URL, actor)
}

// Drain executes the mandatory shutdown protocol before database teardown:
// 1. Closes HTTP server to stop accepting new requests.
// 2. Cancels worker runtime contexts.
// 3. Waits for worker loops to join.
// 4. Closes and drops the isolated test database.
// 5. Cleans up temporary artifact files.
func (a *App) Drain() {
	a.mu.Lock()
	if a.drained {
		a.mu.Unlock()
		return
	}
	a.drained = true
	a.mu.Unlock()

	// 1. Stop HTTP server
	if a.Server != nil {
		a.Server.Close()
	}

	// 2. Cancel worker context & wait
	if a.workerCancel != nil {
		a.workerCancel()
	}
	a.workerWG.Wait()

	// 3. Drop test database
	if a.dbCleanup != nil {
		a.dbCleanup()
	}

	// 4. Cleanup artifacts temp dir
	if a.StorageDir != "" {
		_ = os.RemoveAll(a.StorageDir)
	}
}

// FlushOutbox synchronously publishes all pending outbox events.
func (a *App) FlushOutbox(ctx context.Context) (int, error) {
	return a.Worker.Publisher().Flush(ctx)
}

type roundTripFunc func(req *http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func newMockProbeClient() *http.Client {
	return &http.Client{
		Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
			resp := &http.Response{
				StatusCode: http.StatusOK,
				Header:     make(http.Header),
				Body:       io.NopCloser(strings.NewReader("OK")),
				Request:    req,
			}
			return resp, nil
		}),
	}
}
