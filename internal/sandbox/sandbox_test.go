package sandbox_test

import (
	"context"
	"testing"

	"github.com/vibeeasy/platform/internal/sandbox"
)

func TestSandboxService_Operations(t *testing.T) {
	ctx := context.Background()
	fake := sandbox.NewFakeRuntime()
	svc := sandbox.NewService(fake)

	appID := "app_01k7test1234567890abcdef"

	// 1. Ensure sandbox is active
	info, err := svc.Ensure(ctx, appID)
	if err != nil {
		t.Fatalf("ensure failed: %v", err)
	}
	if info.Status != "ready" {
		t.Fatalf("expected status ready, got %s", info.Status)
	}
	if info.Branch != "vibeeasy/dev" {
		t.Fatalf("expected branch vibeeasy/dev, got %s", info.Branch)
	}

	// 2. Write and read file
	filePath := "src/App.tsx"
	content := []byte("export default function App() { return <div>Hello</div>; }")

	if err := svc.WriteFile(ctx, appID, filePath, content); err != nil {
		t.Fatalf("write file failed: %v", err)
	}

	readBack, err := svc.ReadFile(ctx, appID, filePath)
	if err != nil {
		t.Fatalf("read file failed: %v", err)
	}
	if string(readBack) != string(content) {
		t.Fatalf("expected content %s, got %s", string(content), string(readBack))
	}

	// 3. Search in workspace
	searchRes, err := svc.Search(ctx, appID, "Hello")
	if err != nil {
		t.Fatalf("search failed: %v", err)
	}
	if len(searchRes.Matches) != 1 {
		t.Fatalf("expected 1 match, got %d", len(searchRes.Matches))
	}
	if searchRes.Matches[0].Path != filePath {
		t.Fatalf("expected match in %s, got %s", filePath, searchRes.Matches[0].Path)
	}

	// 4. Exec command
	execRes, err := svc.Exec(ctx, appID, sandbox.ExecRequest{
		Command: []string{"pnpm", "test"},
	})
	if err != nil {
		t.Fatalf("exec failed: %v", err)
	}
	if execRes.ExitCode != 0 {
		t.Fatalf("expected exit code 0, got %d", execRes.ExitCode)
	}

	// 5. Checkpoint
	chkRes, err := svc.Checkpoint(ctx, appID, "Add App component")
	if err != nil {
		t.Fatalf("checkpoint failed: %v", err)
	}
	if chkRes.CommitSHA == "" {
		t.Fatalf("expected non-empty commit SHA")
	}

	// 6. Preview URL
	url, err := svc.PreviewURL(ctx, appID)
	if err != nil {
		t.Fatalf("preview url failed: %v", err)
	}
	if url == "" {
		t.Fatalf("expected preview url")
	}
}
