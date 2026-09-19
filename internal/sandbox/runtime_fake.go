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
}

// NewFakeRuntime constructs a new in-memory FakeRuntime.
func NewFakeRuntime() *FakeRuntime {
	return &FakeRuntime{
		sandboxes: make(map[string]*SandboxInfo),
		files:     make(map[string]map[string][]byte),
		logs:      make(map[string][]string),
	}
}

func (f *FakeRuntime) Ensure(ctx context.Context, appID string) (*SandboxInfo, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	sb, ok := f.sandboxes[appID]
	if !ok {
		sb = &SandboxInfo{
			AppID:     appID,
			Status:    "ready",
			Branch:    "vibeeasy/dev",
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

	cmdStr := strings.Join(req.Command, " ")
	f.logs[appID] = append(f.logs[appID], "$ "+cmdStr)

	// Simulated checkpoint command
	if len(req.Command) >= 2 && req.Command[0] == "git" && req.Command[1] == "commit" {
		return &ExecResult{
			ExitCode: 0,
			Stdout:   "[vibeeasy/dev c0ffee1] Commit changes\n 1 file changed, 1 insertion(+)",
		}, nil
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

func (f *FakeRuntime) Search(ctx context.Context, appID string, query string) (*SearchResult, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	res := &SearchResult{Matches: []SearchMatch{}}
	appFiles, ok := f.files[appID]
	if !ok {
		return res, nil
	}

	for p, content := range appFiles {
		lines := strings.Split(string(content), "\n")
		for i, line := range lines {
			if strings.Contains(line, query) {
				res.Matches = append(res.Matches, SearchMatch{
					Path:       p,
					LineNumber: i + 1,
					LineText:   line,
				})
			}
		}
	}
	return res, nil
}

func (f *FakeRuntime) Processes(ctx context.Context, appID string) ([]ProcessInfo, error) {
	return []ProcessInfo{
		{
			PID:     101,
			Command: []string{"pnpm", "run", "dev"},
			Status:  "running",
		},
	}, nil
}

func (f *FakeRuntime) Logs(ctx context.Context, appID string) ([]string, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	logs, ok := f.logs[appID]
	if !ok {
		return []string{}, nil
	}
	return logs, nil
}

func (f *FakeRuntime) PreviewURL(ctx context.Context, appID string) (string, error) {
	sb, err := f.Ensure(ctx, appID)
	if err != nil {
		return "", err
	}
	return sb.URL, nil
}

func (f *FakeRuntime) Reset(ctx context.Context, appID string) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	delete(f.files, appID)
	delete(f.logs, appID)
	delete(f.sandboxes, appID)
	return nil
}

func (f *FakeRuntime) Stop(ctx context.Context, appID string) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if sb, ok := f.sandboxes[appID]; ok {
		sb.Status = "stopped"
	}
	return nil
}
