package sandbox

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"
)

// FakeRuntime provides an in-memory implementation of SandboxRuntime.
type FakeRuntime struct {
	mu        sync.RWMutex
	sandboxes map[string]*SandboxInfo
	files     map[string]map[string][]byte // appID -> path -> content
	logs      map[string][]string
	specs     map[string]WorkspaceSpec
}

// NewFakeRuntime constructs a new in-memory FakeRuntime.
func NewFakeRuntime() *FakeRuntime {
	return &FakeRuntime{
		sandboxes: make(map[string]*SandboxInfo),
		files:     make(map[string]map[string][]byte),
		logs:      make(map[string][]string),
		specs:     make(map[string]WorkspaceSpec),
	}
}

func (f *FakeRuntime) Hydrate(ctx context.Context, appID string, spec WorkspaceSpec) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	f.specs[appID] = spec
	if _, exists := f.files[appID]; !exists {
		f.files[appID] = make(map[string][]byte)
	}
	return nil
}

func (f *FakeRuntime) Ensure(ctx context.Context, appID string, spec WorkspaceSpec) (*SandboxInfo, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	f.specs[appID] = spec
	sb, ok := f.sandboxes[appID]
	if !ok {
		branch := spec.Branch
		if branch == "" {
			branch = "vibeeasy/dev"
		}
		sb = &SandboxInfo{
			AppID:     appID,
			Status:    "ready",
			Branch:    branch,
			URL:       fmt.Sprintf("https://%s.sandbox.vibeeasy.dev", appID),
			CreatedAt: time.Now(),
		}
		f.sandboxes[appID] = sb
		if _, exists := f.files[appID]; !exists {
			f.files[appID] = make(map[string][]byte)
		}
	}
	return sb, nil
}

func (f *FakeRuntime) Exec(ctx context.Context, appID string, req ExecRequest) (*ExecResult, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	argv := req.Argv
	if len(argv) == 0 {
		argv = req.Command
	}

	cmdStr := strings.Join(argv, " ")
	f.logs[appID] = append(f.logs[appID], "$ "+cmdStr)

	// Simulated git grep command
	if len(argv) >= 2 && argv[0] == "git" && argv[1] == "grep" {
		query := ""
		if len(argv) >= 4 && argv[2] == "-n" && argv[3] == "--" {
			query = argv[4]
		} else if len(argv) >= 3 {
			query = argv[len(argv)-1]
		}
		var matches []string
		if appFiles, ok := f.files[appID]; ok {
			for p, content := range appFiles {
				lines := strings.Split(string(content), "\n")
				for i, line := range lines {
					if strings.Contains(line, query) {
						matches = append(matches, fmt.Sprintf("%s:%d:%s", p, i+1, line))
					}
				}
			}
		}
		if len(matches) == 0 {
			return &ExecResult{ExitCode: 1, Stdout: "", Stderr: ""}, nil
		}
		return &ExecResult{ExitCode: 0, Stdout: strings.Join(matches, "\n")}, nil
	}

	return &ExecResult{
		ExitCode: 0,
		Stdout:   "fake command output",
	}, nil
}

func (f *FakeRuntime) ListFiles(ctx context.Context, appID string, path string) ([]FileEntry, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	appFiles, ok := f.files[appID]
	if !ok {
		return []FileEntry{}, nil
	}

	entries := make([]FileEntry, 0, len(appFiles))
	for p, content := range appFiles {
		if strings.HasPrefix(p, path) {
			entries = append(entries, FileEntry{
				Path:  p,
				IsDir: false,
				Size:  int64(len(content)),
			})
		}
	}
	return entries, nil
}

func (f *FakeRuntime) ReadFile(ctx context.Context, appID string, path string) ([]byte, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	appFiles, ok := f.files[appID]
	if !ok {
		return nil, fmt.Errorf("file not found: %s", path)
	}
	content, ok := appFiles[path]
	if !ok {
		return nil, fmt.Errorf("file not found: %s", path)
	}
	return content, nil
}

func (f *FakeRuntime) WriteFile(ctx context.Context, appID string, path string, content []byte) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if _, ok := f.files[appID]; !ok {
		f.files[appID] = make(map[string][]byte)
	}
	f.files[appID][path] = content
	return nil
}

func (f *FakeRuntime) Checkpoint(ctx context.Context, appID string, message string) (*CheckpointResult, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	return &CheckpointResult{
		CommitSHA: "c0ffee1",
		Clean:     false,
		Files:     1,
		Message:   message,
	}, nil
}

func (f *FakeRuntime) Logs(ctx context.Context, appID string, limit int) (*SandboxLogs, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	devLogs := f.logs[appID]
	if limit > 0 && len(devLogs) > limit {
		devLogs = devLogs[len(devLogs)-limit:]
	}
	if devLogs == nil {
		devLogs = []string{}
	}
	return &SandboxLogs{
		DevServer: devLogs,
	}, nil
}

func (f *FakeRuntime) Inspect(ctx context.Context, appID string) (*InspectResult, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	pid := 101
	port := 5173
	state := "stopped"
	if _, ok := f.sandboxes[appID]; ok {
		state = "running"
	}

	return &InspectResult{
		Status: "ready",
		DevServer: InspectDevServer{
			State: state,
			PID:   &pid,
			Port:  &port,
		},
		Workspace: InspectWorkspace{
			Path: "/workspace/app",
		},
	}, nil
}

func (f *FakeRuntime) SandboxURL(ctx context.Context, appID string) (string, error) {
	return fmt.Sprintf("https://%s.sandbox.vibeeasy.dev", appID), nil
}

func (f *FakeRuntime) DestroySandbox(ctx context.Context, appID string) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	delete(f.files, appID)
	delete(f.logs, appID)
	delete(f.sandboxes, appID)
	delete(f.specs, appID)
	return nil
}
