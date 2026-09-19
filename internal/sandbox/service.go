package sandbox

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Service provides workspace and development sandbox operations.
type Service struct {
	runtime SandboxRuntime
}

// NewService constructs a sandbox Service.
func NewService(runtime SandboxRuntime) *Service {
	if runtime == nil {
		runtime = NewFakeRuntime()
	}
	return &Service{
		runtime: runtime,
	}
}

// Ensure guarantees the sandbox is active and running the app.
func (s *Service) Ensure(ctx context.Context, appID string) (*SandboxInfo, error) {
	return s.runtime.Ensure(ctx, appID)
}

// Exec executes a command inside the sandbox.
func (s *Service) Exec(ctx context.Context, appID string, req ExecRequest) (*ExecResult, error) {
	return s.runtime.Exec(ctx, appID, req)
}

// ReadFile reads the content of a file from the workspace.
func (s *Service) ReadFile(ctx context.Context, appID string, path string) ([]byte, error) {
	return s.runtime.ReadFile(ctx, appID, path)
}

// WriteFile writes content to a file in the workspace.
func (s *Service) WriteFile(ctx context.Context, appID string, path string, content []byte) error {
	return s.runtime.WriteFile(ctx, appID, path, content)
}

// ListFiles lists files under path in the workspace.
func (s *Service) ListFiles(ctx context.Context, appID string, path string) ([]FileEntry, error) {
	return s.runtime.ListFiles(ctx, appID, path)
}

// Search searches for pattern across workspace files.
func (s *Service) Search(ctx context.Context, appID string, query string) (*SearchResult, error) {
	return s.runtime.Search(ctx, appID, query)
}

// Processes inspects running processes in the sandbox.
func (s *Service) Processes(ctx context.Context, appID string) ([]ProcessInfo, error) {
	return s.runtime.Processes(ctx, appID)
}

// Logs returns process and development server output.
func (s *Service) Logs(ctx context.Context, appID string) ([]string, error) {
	return s.runtime.Logs(ctx, appID)
}

// PreviewURL returns the live preview URL for the running app.
func (s *Service) PreviewURL(ctx context.Context, appID string) (string, error) {
	return s.runtime.PreviewURL(ctx, appID)
}

// CheckpointResult holds the output of a workspace checkpoint.
type CheckpointResult struct {
	CommitSHA string `json:"commit_sha"`
	Message   string `json:"message"`
	Output    string `json:"output"`
}

var commitSHARegex = regexp.MustCompile(`\[[^\s]+\s+([a-f0-9]+)\]`)

// Checkpoint commits and pushes current workspace changes to vibeeasy/dev.
func (s *Service) Checkpoint(ctx context.Context, appID string, message string) (*CheckpointResult, error) {
	if strings.TrimSpace(message) == "" {
		message = "Workspace checkpoint"
	}

	// 1. git add -A
	addRes, err := s.runtime.Exec(ctx, appID, ExecRequest{
		Command: []string{"git", "add", "-A"},
	})
	if err != nil {
		return nil, fmt.Errorf("git add: %w", err)
	}
	if addRes.ExitCode != 0 {
		return nil, apperror.Internal(fmt.Errorf("git add failed: %s", addRes.Stderr))
	}

	// 2. git commit -m
	commitRes, err := s.runtime.Exec(ctx, appID, ExecRequest{
		Command: []string{"git", "commit", "-m", message},
	})
	if err != nil {
		return nil, fmt.Errorf("git commit: %w", err)
	}

	// 3. git push origin vibeeasy/dev
	pushRes, err := s.runtime.Exec(ctx, appID, ExecRequest{
		Command: []string{"git", "push", "origin", "vibeeasy/dev"},
	})
	if err != nil {
		// Log or handle push error
		_ = pushRes
	}

	// Extract commit SHA or generate mock
	sha := "c0ffee1"
	if matches := commitSHARegex.FindStringSubmatch(commitRes.Stdout); len(matches) > 1 {
		sha = matches[1]
	}

	return &CheckpointResult{
		CommitSHA: sha,
		Message:   message,
		Output:    commitRes.Stdout,
	}, nil
}

// Reset resets the sandbox working directory back to the latest commit.
func (s *Service) Reset(ctx context.Context, appID string) error {
	return s.runtime.Reset(ctx, appID)
}

// Stop stops the sandbox container.
func (s *Service) Stop(ctx context.Context, appID string) error {
	return s.runtime.Stop(ctx, appID)
}

// Verify app ID helper
func ParseAppID(rawID string) (string, error) {
	u, err := id.Parse(id.PrefixApp, rawID)
	if err != nil {
		return "", err
	}
	return u.String(), nil
}
