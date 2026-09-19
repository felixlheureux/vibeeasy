package sandbox

import (
	"context"
	"time"
)

// SandboxInfo describes the running sandbox state.
type SandboxInfo struct {
	AppID     string    `json:"app_id"`
	Status    string    `json:"status"` // ready, starting, stopped, error
	Branch    string    `json:"branch"`
	URL       string    `json:"url"`
	CreatedAt time.Time `json:"created_at"`
}

// ExecRequest specifies a command execution request in the sandbox.
type ExecRequest struct {
	Command []string          `json:"command"`
	Env     map[string]string `json:"env,omitempty"`
	Cwd     string            `json:"cwd,omitempty"`
	Timeout time.Duration     `json:"timeout,omitempty"`
}

// ExecResult contains the output of a command execution.
type ExecResult struct {
	ExitCode int    `json:"exit_code"`
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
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

// SandboxRuntime is the capability interface to the Cloudflare Sandbox.
type SandboxRuntime interface {
	Ensure(ctx context.Context, appID string) (*SandboxInfo, error)
	Exec(ctx context.Context, appID string, req ExecRequest) (*ExecResult, error)
	ListFiles(ctx context.Context, appID string, path string) ([]FileEntry, error)
	ReadFile(ctx context.Context, appID string, path string) ([]byte, error)
	WriteFile(ctx context.Context, appID string, path string, content []byte) error
	Search(ctx context.Context, appID string, query string) (*SearchResult, error)
	Processes(ctx context.Context, appID string) ([]ProcessInfo, error)
	Logs(ctx context.Context, appID string) ([]string, error)
	PreviewURL(ctx context.Context, appID string) (string, error)
	Reset(ctx context.Context, appID string) error
	Stop(ctx context.Context, appID string) error
}
