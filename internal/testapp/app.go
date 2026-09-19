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
	"github.com/vibeeasy/platform/internal/previews"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/source"
	"github.com/vibeeasy/platform/internal/worker"
)

// App encapsulates the running test control-plane application and worker runtime.
type App struct {
	DB              *bun.DB
	DBURL           string
	Server          *httptest.Server
	Apps            *apps.Service
	Source          *source.Service
	Artifacts       *artifacts.Service
	Deployments     *deployments.Service
	Operations      *operations.Service
	Previews        *previews.Service
	PreviewRuntime  *previews.FakeRuntime
	Cloudflare      *cloudflare.FakeClient
	Storage         artifacts.Storage
	StorageDir      string
	SourceStorageDir string
	Queue           *queue.DevQueue
	Worker          *worker.Engine
	WorkflowEngine  *deployments.WorkflowEngine
	PreviewWorkflowEngine *previews.WorkflowEngine
	Clock           *clock.MockClock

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
	previewRuntime previews.PreviewRuntime
}

// WithPreviewRuntime overrides the default FakeRuntime with a custom preview runtime implementation.
func WithPreviewRuntime(rt previews.PreviewRuntime) AppOption {
	return func(o *appOptions) {
		o.previewRuntime = rt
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

	// 3. Artifact and Source storage in temp dirs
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

	sourceStorageDir, err := os.MkdirTemp("", "testapp-source-*")
	if err != nil {
		_ = os.RemoveAll(storageDir)
		dbCleanup()
		return nil, fmt.Errorf("create source storage dir: %w", err)
	}
	sourceStorage, err := source.NewLocalStorage(sourceStorageDir)
	if err != nil {
		_ = os.RemoveAll(sourceStorageDir)
		_ = os.RemoveAll(storageDir)
		dbCleanup()
		return nil, fmt.Errorf("initialize source storage: %w", err)
	}

	// 4. Platform primitives
	clk := clock.NewMock(time.Now().UTC())
	cfFake := cloudflare.NewFakeClient()
	devQueue := queue.NewDevQueue(db, "test-worker-"+uuid.New().String()[:8])
	logger := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelWarn}))

	// 5. Centralized bootstrap
	services := bootstrap.NewServices(db, storage, clk)
	services.Source.SetStorage(sourceStorage)
	srv := bootstrap.NewAPIServer(services, bootstrap.APIConfig{
		Port:       0,
		IsDev:      true,
		Cloudflare: cfFake,
	})
	ts := httptest.NewServer(srv.Echo)

	probeClient := newMockProbeClient()
	var prvFake *previews.FakeRuntime
	prvRuntime := opt.previewRuntime
	if prvRuntime == nil {
		prvFake = previews.NewFakeRuntime()
		prvRuntime = prvFake
	} else if fake, ok := prvRuntime.(*previews.FakeRuntime); ok {
		prvFake = fake
	}

	workerEngine, wfEngine, prvWfEngine := bootstrap.NewWorkerEngine(bootstrap.WorkerConfig{
		DB:             db,
		Queue:          devQueue,
		Services:       services,
		Cloudflare:     cfFake,
		Storage:        storage,
		PreviewRuntime: prvRuntime,
		ProbeClient:    probeClient,
		Logger:         logger,
	})

	workerCtx, workerCancel := context.WithCancel(context.Background())

	app := &App{
		DB:                    db,
		DBURL:                 dbURL,
		Server:                ts,
		Apps:                  services.Apps,
		Source:                services.Source,
		Artifacts:             services.Artifacts,
		Deployments:           services.Deployments,
		Operations:            services.Operations,
		Previews:              services.Previews,
		PreviewRuntime:        prvFake,
		Cloudflare:            cfFake,
		Storage:               storage,
		StorageDir:            storageDir,
		SourceStorageDir:      sourceStorageDir,
		Queue:                 devQueue,
		Worker:                workerEngine,
		WorkflowEngine:        wfEngine,
		PreviewWorkflowEngine: prvWfEngine,
		Clock:                 clk,
		workerCtx:             workerCtx,
		workerCancel:          workerCancel,
		dbCleanup:             dbCleanup,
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

	// 4. Cleanup artifacts and source temp dirs
	if a.StorageDir != "" {
		_ = os.RemoveAll(a.StorageDir)
	}
	if a.SourceStorageDir != "" {
		_ = os.RemoveAll(a.SourceStorageDir)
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
