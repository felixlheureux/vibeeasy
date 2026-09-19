package sandbox_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/sandbox"
)

func TestBridgeClient_AllOperations(t *testing.T) {
	appID := "test-app-123"
	secret := "test-secret-token"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get("Authorization")
		if auth != "Bearer "+secret {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}

		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/workspaces/"+appID+"/hydrate":
			var body struct {
				Repository string `json:"repository"`
				Branch     string `json:"branch"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			if body.Repository != "vibeeasy/app-123" || body.Branch != "vibeeasy/dev" {
				http.Error(w, "unexpected spec", http.StatusBadRequest)
				return
			}
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status":"ok"}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1/workspaces/"+appID+"/ensure":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"status": "ready",
				"url": "https://test.sandbox.vibeeasy.dev",
				"workspace": {
					"branch": "vibeeasy/dev"
				}
			}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1/workspaces/"+appID+"/exec":
			var body struct {
				Argv []string `json:"argv"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			if len(body.Argv) == 0 {
				http.Error(w, "empty argv", http.StatusBadRequest)
				return
			}
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"exit_code": 0,
				"stdout": "success output",
				"stderr": "",
				"timed_out": false,
				"truncated": false
			}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1/workspaces/"+appID+"/file":
			path := r.URL.Query().Get("path")
			if path == "notfound.txt" {
				http.Error(w, "not found", http.StatusNotFound)
				return
			}
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("file content: " + path))

		case r.Method == http.MethodPut && r.URL.Path == "/v1/workspaces/"+appID+"/file":
			bodyBytes, _ := io.ReadAll(r.Body)
			if string(bodyBytes) != "new content" {
				http.Error(w, "unexpected body", http.StatusBadRequest)
				return
			}
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status":"ok"}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1/workspaces/"+appID+"/files":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"files": [
					{"path": "package.json", "is_dir": false, "size": 120},
					{"path": "src", "is_dir": true, "size": 0}
				]
			}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1/workspaces/"+appID+"/checkpoint":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"commit_sha": "abc1234",
				"clean": false,
				"files": 1,
				"message": "test commit"
			}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1/workspaces/"+appID+"/logs":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"dev_server": ["ready in 100ms", "VITE v5.0 ready"]
			}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1/workspaces/"+appID+"/inspect":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"status": "ready",
				"dev_server": {
					"state": "running",
					"pid": 42,
					"port": 5173
				},
				"workspace": {
					"path": "/workspace/app"
				}
			}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1/workspaces/"+appID+"/url":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"url": "https://test.sandbox.vibeeasy.dev",
				"app_id": "` + appID + `"
			}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1/workspaces/"+appID+"/destroy":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status":"ok"}`))

		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := sandbox.NewBridgeClient(server.URL, secret)
	ctx := context.Background()
	spec := sandbox.WorkspaceSpec{
		Repository: "vibeeasy/app-123",
		Branch:     "vibeeasy/dev",
	}

	// 1. Hydrate
	if err := client.Hydrate(ctx, appID, spec); err != nil {
		t.Fatalf("Hydrate failed: %v", err)
	}

	// 2. Ensure
	info, err := client.Ensure(ctx, appID, spec)
	if err != nil {
		t.Fatalf("Ensure failed: %v", err)
	}
	if info.URL != "https://test.sandbox.vibeeasy.dev" || info.Status != "ready" {
		t.Fatalf("unexpected info: %+v", info)
	}

	// 3. Exec
	execRes, err := client.Exec(ctx, appID, sandbox.ExecRequest{
		Argv:    []string{"pnpm", "test"},
		Timeout: 5 * time.Second,
	})
	if err != nil {
		t.Fatalf("Exec failed: %v", err)
	}
	if execRes.ExitCode != 0 || execRes.Stdout != "success output" {
		t.Fatalf("unexpected exec result: %+v", execRes)
	}

	// 4. ReadFile
	content, err := client.ReadFile(ctx, appID, "src/index.ts")
	if err != nil {
		t.Fatalf("ReadFile failed: %v", err)
	}
	if string(content) != "file content: src/index.ts" {
		t.Fatalf("unexpected content: %s", string(content))
	}

	// 4b. ReadFile 404
	_, err = client.ReadFile(ctx, appID, "notfound.txt")
	if err == nil {
		t.Fatal("expected 404 error for notfound.txt")
	}

	// 5. WriteFile
	if err := client.WriteFile(ctx, appID, "test.txt", []byte("new content")); err != nil {
		t.Fatalf("WriteFile failed: %v", err)
	}

	// 6. ListFiles
	files, err := client.ListFiles(ctx, appID, ".")
	if err != nil {
		t.Fatalf("ListFiles failed: %v", err)
	}
	if len(files) != 2 || files[0].Path != "package.json" {
		t.Fatalf("unexpected files: %+v", files)
	}

	// 7. Checkpoint
	chk, err := client.Checkpoint(ctx, appID, "test commit")
	if err != nil {
		t.Fatalf("Checkpoint failed: %v", err)
	}
	if chk.CommitSHA != "abc1234" || chk.Clean {
		t.Fatalf("unexpected checkpoint: %+v", chk)
	}

	// 8. Logs
	logs, err := client.Logs(ctx, appID, 50)
	if err != nil {
		t.Fatalf("Logs failed: %v", err)
	}
	if len(logs.DevServer) != 2 {
		t.Fatalf("unexpected logs: %+v", logs)
	}

	// 9. Inspect
	insp, err := client.Inspect(ctx, appID)
	if err != nil {
		t.Fatalf("Inspect failed: %v", err)
	}
	if insp.DevServer.State != "running" || *insp.DevServer.PID != 42 {
		t.Fatalf("unexpected inspect: %+v", insp)
	}

	// 10. SandboxURL
	url, err := client.SandboxURL(ctx, appID)
	if err != nil {
		t.Fatalf("SandboxURL failed: %v", err)
	}
	if url != "https://test.sandbox.vibeeasy.dev" {
		t.Fatalf("unexpected url: %s", url)
	}

	// 11. DestroySandbox
	if err := client.DestroySandbox(ctx, appID); err != nil {
		t.Fatalf("DestroySandbox failed: %v", err)
	}
}

func TestBridgeClient_BridgeOutputShapeParity(t *testing.T) {
	appID := "test-app-parity"
	secret := "bridge-secret"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/workspaces/"+appID+"/ensure":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"workspace": {
					"workspace_id": "` + appID + `",
					"status": "ready",
					"branch": "vibeeasy/dev",
					"head_sha": "def456",
					"dev_process_id": "proc_123",
					"dev_process_port": 5173
				},
				"sandbox_url": "https://bridge.host/s/v1.tok123/"
			}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1/workspaces/"+appID+"/logs":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{
				"process_id": "proc_123",
				"stdout": "VITE v5.4.14 ready in 150 ms\n➜  Local:   http://localhost:5173/\n",
				"stderr": "",
				"truncated": false,
				"status": "running"
			}`))

		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := sandbox.NewBridgeClient(server.URL, secret)
	ctx := context.Background()

	// Verify Ensure extracts workspace.status and sandbox_url
	info, err := client.Ensure(ctx, appID, sandbox.WorkspaceSpec{
		Repository: "vibeeasy/app-parity",
		Branch:     "vibeeasy/dev",
	})
	if err != nil {
		t.Fatalf("Ensure failed: %v", err)
	}
	if info.Status != "ready" {
		t.Fatalf("expected status 'ready', got '%s'", info.Status)
	}
	if info.URL != "https://bridge.host/s/v1.tok123/" {
		t.Fatalf("expected sandbox_url parsed, got '%s'", info.URL)
	}

	// Verify Logs parses stdout into lines
	logs, err := client.Logs(ctx, appID, 50)
	if err != nil {
		t.Fatalf("Logs failed: %v", err)
	}
	if len(logs.DevServer) != 2 {
		t.Fatalf("expected 2 lines in DevServer logs, got %d: %+v", len(logs.DevServer), logs.DevServer)
	}
	if logs.DevServer[0] != "VITE v5.4.14 ready in 150 ms" {
		t.Fatalf("unexpected line 0: %s", logs.DevServer[0])
	}
}
