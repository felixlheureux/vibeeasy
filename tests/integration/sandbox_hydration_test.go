package integration

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/repositories"
	"github.com/vibeeasy/platform/internal/sandbox"
	"github.com/vibeeasy/platform/internal/testapp"
)

const hydratedAppSource = "export default function App() { return 'hydrated'; }"

type sandboxRuntimeCall struct {
	method string
	appID  string
	spec   sandbox.WorkspaceSpec
}

type recordingSandboxRuntime struct {
	sandbox.SandboxRuntime

	mu    sync.Mutex
	calls []sandboxRuntimeCall
}

func newRecordingSandboxRuntime() *recordingSandboxRuntime {
	return &recordingSandboxRuntime{SandboxRuntime: sandbox.NewFakeRuntime()}
}

func (r *recordingSandboxRuntime) Hydrate(ctx context.Context, appID string, spec sandbox.WorkspaceSpec) error {
	r.record(sandboxRuntimeCall{method: "hydrate", appID: appID, spec: spec})
	if err := r.SandboxRuntime.Hydrate(ctx, appID, spec); err != nil {
		return err
	}
	return r.SandboxRuntime.WriteFile(ctx, appID, "src/App.tsx", []byte(hydratedAppSource))
}

func (r *recordingSandboxRuntime) Exec(ctx context.Context, appID string, req sandbox.ExecRequest) (*sandbox.ExecResult, error) {
	r.record(sandboxRuntimeCall{method: "exec", appID: appID})
	return r.SandboxRuntime.Exec(ctx, appID, req)
}

func (r *recordingSandboxRuntime) ReadFile(ctx context.Context, appID string, path string) ([]byte, error) {
	r.record(sandboxRuntimeCall{method: "read_file", appID: appID})
	return r.SandboxRuntime.ReadFile(ctx, appID, path)
}

func (r *recordingSandboxRuntime) record(call sandboxRuntimeCall) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.calls = append(r.calls, call)
}

func (r *recordingSandboxRuntime) resetCalls() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.calls = nil
}

func (r *recordingSandboxRuntime) recordedCalls() []sandboxRuntimeCall {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]sandboxRuntimeCall(nil), r.calls...)
}

func TestSandboxWorkspaceOperationsHydrateBeforeRuntimeCall(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	runtime := newRecordingSandboxRuntime()
	app, err := testapp.NewApp(ctx, sharedHarness, testapp.WithSandboxRuntime(runtime))
	require.NoError(t, err)
	defer app.Drain()

	actor := testapp.DevAdminActor()
	createdApp, _, err := app.Apps.Create(ctx, actor, apps.CreateAppCommand{Name: "Sandbox Hydration Test"})
	require.NoError(t, err)

	appID := createdApp.ID.String()
	expectedSpec := sandbox.WorkspaceSpec{
		RepositoryFullName: "vibeeasy/app-" + appID,
		Branch:             repositories.DevelopmentBranch,
	}

	runtime.resetCalls()
	execResult, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{Argv: []string{"git", "status"}})
	require.NoError(t, err)
	require.Equal(t, 0, execResult.ExitCode)
	require.Equal(t, []sandboxRuntimeCall{
		{method: "hydrate", appID: appID, spec: expectedSpec},
		{method: "exec", appID: appID},
	}, runtime.recordedCalls())

	// Simulate loss of physical compute, then prove reads take the same hydration path.
	require.NoError(t, app.Sandbox.DestroySandbox(ctx, actor, appID))
	runtime.resetCalls()

	content, err := app.Sandbox.ReadFile(ctx, actor, appID, "src/App.tsx")
	require.NoError(t, err)
	require.Equal(t, hydratedAppSource, string(content))
	require.Equal(t, []sandboxRuntimeCall{
		{method: "hydrate", appID: appID, spec: expectedSpec},
		{method: "read_file", appID: appID},
	}, runtime.recordedCalls())
}
