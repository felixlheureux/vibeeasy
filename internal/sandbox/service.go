package sandbox

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/repositories"
)

// Service provides workspace and development sandbox operations.
type Service struct {
	runtime SandboxRuntime
	appsSvc *apps.Service
	repoSvc *repositories.Service
}

// NewService constructs a sandbox Service.
func NewService(runtime SandboxRuntime, appsSvc *apps.Service, repoSvc *repositories.Service) *Service {
	if runtime == nil {
		panic("runtime is required for sandbox.Service")
	}
	if appsSvc == nil {
		panic("appsSvc is required for sandbox.Service")
	}
	if repoSvc == nil {
		panic("repoSvc is required for sandbox.Service")
	}
	return &Service{
		runtime: runtime,
		appsSvc: appsSvc,
		repoSvc: repoSvc,
	}
}

func (s *Service) resolveAppAndSpec(ctx context.Context, actor identity.Actor, rawAppID string) (*apps.App, WorkspaceSpec, error) {
	appUUID, err := ParseAppUUID(rawAppID)
	if err != nil {
		return nil, WorkspaceSpec{}, err
	}

	app, err := s.appsSvc.Get(ctx, actor, appUUID)
	if err != nil {
		return nil, WorkspaceSpec{}, err
	}

	repo, err := s.repoSvc.GetByAppID(ctx, app.ID)
	if err != nil {
		return nil, WorkspaceSpec{}, fmt.Errorf("get repository: %w", err)
	}

	spec := WorkspaceSpec{
		RepositoryFullName: repo.ProviderRepositoryID,
		Branch:             repo.DevelopmentBranch,
	}
	return app, spec, nil
}

func (s *Service) ensureHydrated(ctx context.Context, actor identity.Actor, rawAppID string) (*apps.App, error) {
	app, spec, err := s.resolveAppAndSpec(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}

	if err := s.runtime.Hydrate(ctx, app.ID.String(), spec); err != nil {
		return nil, fmt.Errorf("hydrate sandbox workspace: %w", err)
	}

	return app, nil
}

func (s *Service) authorizeApp(ctx context.Context, actor identity.Actor, rawAppID string) (*apps.App, error) {
	appUUID, err := ParseAppUUID(rawAppID)
	if err != nil {
		return nil, err
	}
	return s.appsSvc.Get(ctx, actor, appUUID)
}

// Ensure guarantees the sandbox is hydrated and running the app dev server.
func (s *Service) Ensure(ctx context.Context, actor identity.Actor, rawAppID string) (*SandboxInfo, error) {
	app, spec, err := s.resolveAppAndSpec(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}
	return s.runtime.Ensure(ctx, app.ID.String(), spec)
}

// Exec executes a command inside the sandbox after ensuring hydration.
func (s *Service) Exec(ctx context.Context, actor identity.Actor, rawAppID string, req ExecRequest) (*ExecResult, error) {
	app, err := s.ensureHydrated(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}
	return s.runtime.Exec(ctx, app.ID.String(), req)
}

// ReadFile reads the content of a file from the workspace after ensuring hydration.
func (s *Service) ReadFile(ctx context.Context, actor identity.Actor, rawAppID string, path string) ([]byte, error) {
	app, err := s.ensureHydrated(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}
	return s.runtime.ReadFile(ctx, app.ID.String(), path)
}

// WriteFile writes content to a file in the workspace after ensuring hydration.
func (s *Service) WriteFile(ctx context.Context, actor identity.Actor, rawAppID string, path string, content []byte) error {
	app, err := s.ensureHydrated(ctx, actor, rawAppID)
	if err != nil {
		return err
	}
	return s.runtime.WriteFile(ctx, app.ID.String(), path, content)
}

// ListFiles lists files under path in the workspace after ensuring hydration.
func (s *Service) ListFiles(ctx context.Context, actor identity.Actor, rawAppID string, path string) ([]FileEntry, error) {
	app, err := s.ensureHydrated(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}
	return s.runtime.ListFiles(ctx, app.ID.String(), path)
}

// Search searches for pattern across workspace files using git grep.
func (s *Service) Search(ctx context.Context, actor identity.Actor, rawAppID string, query string) (*SearchResult, error) {
	res, err := s.Exec(ctx, actor, rawAppID, ExecRequest{
		Argv: []string{"git", "grep", "-n", "--", query},
	})
	if err != nil {
		return nil, err
	}

	result := &SearchResult{Matches: []SearchMatch{}}
	if res.ExitCode != 0 || strings.TrimSpace(res.Stdout) == "" {
		return result, nil
	}

	for _, line := range strings.Split(res.Stdout, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		parts := strings.SplitN(trimmed, ":", 3)
		if len(parts) >= 3 {
			lineNum, _ := strconv.Atoi(parts[1])
			result.Matches = append(result.Matches, SearchMatch{
				Path:       parts[0],
				LineNumber: lineNum,
				LineText:   parts[2],
			})
		}
	}
	return result, nil
}

// Processes inspects running processes in the sandbox.
func (s *Service) Processes(ctx context.Context, actor identity.Actor, rawAppID string) ([]ProcessInfo, error) {
	insp, err := s.Inspect(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}

	var procs []ProcessInfo
	if insp.DevServer.State == "running" {
		pid := 0
		if insp.DevServer.PID != nil {
			pid = *insp.DevServer.PID
		}
		procID := ""
		if insp.DevServer.ProcessID != nil {
			procID = *insp.DevServer.ProcessID
		}
		procs = append(procs, ProcessInfo{
			ID:      procID,
			PID:     pid,
			Command: []string{"pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"},
			Status:  "running",
		})
	}
	return procs, nil
}

// Logs returns process and development server output without mutating compute.
func (s *Service) Logs(ctx context.Context, actor identity.Actor, rawAppID string) ([]string, error) {
	app, err := s.authorizeApp(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}

	logs, err := s.runtime.Logs(ctx, app.ID.String(), 100)
	if err != nil {
		return nil, err
	}
	if logs == nil || logs.DevServer == nil {
		return []string{}, nil
	}
	return logs.DevServer, nil
}

// Inspect returns observational compute and dev server state without mutating compute.
func (s *Service) Inspect(ctx context.Context, actor identity.Actor, rawAppID string) (*InspectResult, error) {
	app, err := s.authorizeApp(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}
	return s.runtime.Inspect(ctx, app.ID.String())
}

// PreviewURL returns the live preview URL for the running app.
func (s *Service) PreviewURL(ctx context.Context, actor identity.Actor, rawAppID string) (string, error) {
	app, spec, err := s.resolveAppAndSpec(ctx, actor, rawAppID)
	if err != nil {
		return "", err
	}
	info, err := s.runtime.Ensure(ctx, app.ID.String(), spec)
	if err != nil {
		return "", err
	}
	return info.URL, nil
}

// Checkpoint commits and pushes current workspace changes to vibeeasy/dev via the bridge.
func (s *Service) Checkpoint(ctx context.Context, actor identity.Actor, rawAppID string, message string) (*CheckpointResult, error) {
	if strings.TrimSpace(message) == "" {
		message = "Workspace checkpoint"
	}

	app, err := s.authorizeApp(ctx, actor, rawAppID)
	if err != nil {
		return nil, err
	}

	return s.runtime.Checkpoint(ctx, app.ID.String(), message)
}

// DestroySandbox stops compute and cleans up sandbox resources for an app.
func (s *Service) DestroySandbox(ctx context.Context, actor identity.Actor, rawAppID string) error {
	app, err := s.authorizeApp(ctx, actor, rawAppID)
	if err != nil {
		return err
	}
	return s.runtime.DestroySandbox(ctx, app.ID.String())
}

// ParseAppUUID parses a raw app identifier (either prefixed app_... or UUID) into a uuid.UUID.
func ParseAppUUID(rawID string) (uuid.UUID, error) {
	if strings.HasPrefix(rawID, id.PrefixApp) {
		return id.Parse(id.PrefixApp, rawID)
	}
	u, err := uuid.Parse(rawID)
	if err != nil {
		return uuid.Nil, apperror.Validation("invalid app id format", map[string]string{"app_id": rawID})
	}
	return u, nil
}

// ParseAppID parses and normalizes a raw app identifier into a UUID string.
func ParseAppID(rawID string) (string, error) {
	u, err := ParseAppUUID(rawID)
	if err != nil {
		return "", err
	}
	return u.String(), nil
}
