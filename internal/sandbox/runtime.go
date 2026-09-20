package sandbox

import (
	"context"
	"time"
)

// WorkspaceSpec describes the source repository coordinates for internal sandbox hydration.
// NOTE: This is strictly an internal control-plane to bridge DTO, never exposed to public APIs or MCP tools.
type WorkspaceSpec struct {
	RepositoryFullName string `json:"repository_full_name"`
	Branch             string `json:"branch"`
}

// WorkspaceTimings captures internal operation stopwatch durations in milliseconds.
type WorkspaceTimings struct {
	GitHydrateMs        int64 `json:"git_hydrate_ms"`
	DependencyInstallMs int64 `json:"dependency_install_ms"`
	DevServerReadyMs    int64 `json:"dev_server_ready_ms"`
	EnsureTotalMs       int64 `json:"ensure_total_ms"`
}

// SandboxInfo describes the running sandbox state.
type SandboxInfo struct {
	AppID     string            `json:"app_id"`
	Status    string            `json:"status"` // ready, starting, stopped, error
	Branch    string            `json:"branch"`
	URL       string            `json:"url"`
	Timings   *WorkspaceTimings `json:"timings_ms,omitempty"`
	CreatedAt time.Time         `json:"created_at"`
}

// ExecRequest specifies a command execution request in the sandbox.
type ExecRequest struct {
	Argv    []string          `json:"argv"`
	Command []string          `json:"command,omitempty"` // legacy alias for Argv
	Env     map[string]string `json:"env,omitempty"`
	Cwd     string            `json:"cwd,omitempty"`
	Timeout time.Duration     `json:"timeout,omitempty"`
}

// ExecResult contains the output of a command execution.
type ExecResult struct {
	ExitCode  int    `json:"exit_code"`
	Stdout    string `json:"stdout"`
	Stderr    string `json:"stderr"`
	TimedOut  bool   `json:"timed_out,omitempty"`
	Truncated bool   `json:"truncated,omitempty"`
}

// CheckpointResult holds the output of a workspace checkpoint.
type CheckpointResult struct {
	CommitSHA string `json:"commit_sha"`
	Clean     bool   `json:"clean"`
	Files     int    `json:"files"`
	Message   string `json:"message"`
}

// SandboxLogs contains bounded dev server log lines.
type SandboxLogs struct {
	DevServer []string `json:"dev_server"`
}

// InspectResult describes the current status of the sandbox compute, dev process, and workspace.
type InspectResult struct {
	Status    string           `json:"status"`
	DevServer InspectDevServer `json:"dev_server"`
	Workspace InspectWorkspace `json:"workspace"`
}

// InspectDevServer describes the dev server process.
type InspectDevServer struct {
	State     string  `json:"state"`
	ProcessID *string `json:"process_id,omitempty"`
	PID       *int    `json:"pid,omitempty"`
	Port      *int    `json:"port,omitempty"`
}

// InspectWorkspace describes the workspace directory.
type InspectWorkspace struct {
	Path string `json:"path"`
}

// SearchResult contains matches for a workspace search.
type SearchResult struct {
	Matches []SearchMatch `json:"matches"`
}

// SearchMatch represents a single search match.
type SearchMatch struct {
	Path       string `json:"path"`
	LineNumber int    `json:"line_number"`
	LineText   string `json:"line_text"`
}

// ProcessInfo represents a running process inside the sandbox.
type ProcessInfo struct {
	ID      string   `json:"id"`
	PID     int      `json:"pid"`
	Command []string `json:"command"`
	Status  string   `json:"status"`
}

// FileEntry represents a file or directory in the workspace.
type FileEntry struct {
	Path  string `json:"path"`
	IsDir bool   `json:"is_dir"`
	Size  int64  `json:"size"`
}

// SandboxRuntime is the capability interface to the Cloudflare Sandbox bridge.
type SandboxRuntime interface {
	Hydrate(ctx context.Context, appID string, spec WorkspaceSpec) error
	Ensure(ctx context.Context, appID string, spec WorkspaceSpec) (*SandboxInfo, error)
	Exec(ctx context.Context, appID string, req ExecRequest) (*ExecResult, error)
	ReadFile(ctx context.Context, appID string, path string) ([]byte, error)
	WriteFile(ctx context.Context, appID string, path string, content []byte) error
	ListFiles(ctx context.Context, appID string, path string) ([]FileEntry, error)
	Checkpoint(ctx context.Context, appID string, message string) (*CheckpointResult, error)
	Logs(ctx context.Context, appID string, limit int) (*SandboxLogs, error)
	Inspect(ctx context.Context, appID string) (*InspectResult, error)
	DestroySandbox(ctx context.Context, appID string) error
}
