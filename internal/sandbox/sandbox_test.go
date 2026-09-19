package sandbox_test

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/sandbox"
)

func TestSandbox_StrictConstructors(t *testing.T) {
	fake := sandbox.NewFakeRuntime()

	assertPanics := func(name string, f func()) {
		defer func() {
			if r := recover(); r == nil {
				t.Fatalf("%s: expected panic, got nil", name)
			}
		}()
		f()
	}

	assertPanics("nil runtime", func() {
		sandbox.NewService(nil, nil, nil)
	})
	assertPanics("nil appsSvc", func() {
		sandbox.NewService(fake, nil, nil)
	})
}

func TestFakeRuntime_Lifecycle(t *testing.T) {
	ctx := context.Background()
	fake := sandbox.NewFakeRuntime()
	appID := "test-app-001"
	spec := sandbox.WorkspaceSpec{
		Repository: "vibeeasy/app-test",
		Branch:     "vibeeasy/dev",
	}

	// 1. Hydrate
	if err := fake.Hydrate(ctx, appID, spec); err != nil {
		t.Fatalf("hydrate failed: %v", err)
	}

	// 2. Ensure
	info, err := fake.Ensure(ctx, appID, spec)
	if err != nil {
		t.Fatalf("ensure failed: %v", err)
	}
	if info.Status != "ready" || info.Branch != "vibeeasy/dev" {
		t.Fatalf("unexpected info: %+v", info)
	}

	// 3. File ops
	filePath := "src/index.ts"
	content := []byte("console.log('hello world')")
	if err := fake.WriteFile(ctx, appID, filePath, content); err != nil {
		t.Fatalf("write file failed: %v", err)
	}

	readContent, err := fake.ReadFile(ctx, appID, filePath)
	if err != nil {
		t.Fatalf("read file failed: %v", err)
	}
	if string(readContent) != string(content) {
		t.Fatalf("expected content %s, got %s", string(content), string(readContent))
	}

	files, err := fake.ListFiles(ctx, appID, "src")
	if err != nil {
		t.Fatalf("list files failed: %v", err)
	}
	if len(files) != 1 || files[0].Path != filePath {
		t.Fatalf("unexpected files: %+v", files)
	}

	// 4. Exec git grep
	execRes, err := fake.Exec(ctx, appID, sandbox.ExecRequest{
		Argv: []string{"git", "grep", "-n", "--", "hello"},
	})
	if err != nil {
		t.Fatalf("exec git grep failed: %v", err)
	}
	if execRes.ExitCode != 0 || len(execRes.Stdout) == 0 {
		t.Fatalf("unexpected grep res: %+v", execRes)
	}

	// 5. Checkpoint
	chk, err := fake.Checkpoint(ctx, appID, "Save work")
	if err != nil {
		t.Fatalf("checkpoint failed: %v", err)
	}
	if chk.CommitSHA != "c0ffee1" || chk.Clean {
		t.Fatalf("unexpected checkpoint: %+v", chk)
	}

	// 6. Logs & Inspect
	logs, err := fake.Logs(ctx, appID, 10)
	if err != nil {
		t.Fatalf("logs failed: %v", err)
	}
	if len(logs.DevServer) == 0 {
		t.Fatal("expected logged commands in dev_server logs")
	}

	insp, err := fake.Inspect(ctx, appID)
	if err != nil {
		t.Fatalf("inspect failed: %v", err)
	}
	if insp.DevServer.State != "running" {
		t.Fatalf("expected dev server running, got %s", insp.DevServer.State)
	}

	// 7. Preview URL & Destroy
	url, err := fake.SandboxURL(ctx, appID)
	if err != nil {
		t.Fatalf("preview url failed: %v", err)
	}
	if url == "" {
		t.Fatal("expected url")
	}

	if err := fake.DestroySandbox(ctx, appID); err != nil {
		t.Fatalf("destroy failed: %v", err)
	}

	// After destroy, file should be gone
	_, err = fake.ReadFile(ctx, appID, filePath)
	if err == nil {
		t.Fatal("expected error reading file after destroy")
	}
}

func TestSandbox_ParseAppID(t *testing.T) {
	rawUUID := uuid.New()
	prefixed := id.Format(id.PrefixApp, rawUUID)

	parsed1, err := sandbox.ParseAppUUID(prefixed)
	if err != nil {
		t.Fatalf("failed to parse prefixed app ID: %v", err)
	}
	if parsed1 != rawUUID {
		t.Fatalf("expected %s, got %s", rawUUID, parsed1)
	}

	parsed2, err := sandbox.ParseAppUUID(rawUUID.String())
	if err != nil {
		t.Fatalf("failed to parse raw UUID: %v", err)
	}
	if parsed2 != rawUUID {
		t.Fatalf("expected %s, got %s", rawUUID, parsed2)
	}

	_, err = sandbox.ParseAppUUID("invalid-id")
	if err == nil {
		t.Fatal("expected error parsing invalid ID")
	}
}
