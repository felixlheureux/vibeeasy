package cloudflare_test

import (
	"archive/tar"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/previews"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

type mockFence struct {
	acceptedGeneration int64
	acceptedCommand    string
	acceptedDigest     string
	status             string
	url                string
	currentRevID       string
}

type mockBridgeServer struct {
	mu     sync.Mutex
	token  string
	fences map[string]*mockFence
	logs   map[string][]string
}

func newMockBridgeServer(token string) *mockBridgeServer {
	return &mockBridgeServer{
		token:  token,
		fences: make(map[string]*mockFence),
		logs:   make(map[string][]string),
	}
}

func (s *mockBridgeServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// 1. Auth check
	auth := r.Header.Get("Authorization")
	if s.token != "" && auth != "Bearer "+s.token {
		w.WriteHeader(http.StatusUnauthorized)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": "unauthorized"})
		return
	}

	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 || parts[0] != "v1" || parts[1] != "previews" {
		http.NotFound(w, r)
		return
	}

	previewID := parts[2]
	s.mu.Lock()
	defer s.mu.Unlock()

	fence, exists := s.fences[previewID]
	if !exists {
		fence = &mockFence{
			acceptedGeneration: 0,
			status:             "pending",
		}
		s.fences[previewID] = fence
	}

	// GET /v1/previews/:preview_id
	if r.Method == http.MethodGet && len(parts) == 3 {
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeRuntimeResponse{
			PreviewID:          previewID,
			Status:             fence.status,
			URL:                fence.url,
			CurrentRevisionID:  &fence.currentRevID,
			AcceptedGeneration: fence.acceptedGeneration,
		})
		return
	}

	// GET /v1/previews/:preview_id/logs
	if r.Method == http.MethodGet && len(parts) == 4 && parts[3] == "logs" {
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeLogsResponse{
			PreviewID: previewID,
			Logs:      s.logs[previewID],
		})
		return
	}

	// Mutating commands: start, sync, reset, restart, stop
	action := parts[3]
	genStr := r.Header.Get("X-Preview-Generation")
	var reqGen int64
	var digest string

	if action == "start" || action == "sync" || action == "reset" {
		digest = r.Header.Get("X-Snapshot-Digest")
		// Verify tarball extraction is valid
		gr, err := gzip.NewReader(r.Body)
		if err != nil {
			http.Error(w, "invalid gzip: "+err.Error(), http.StatusBadRequest)
			return
		}
		tr := tar.NewReader(gr)
		for {
			_, err := tr.Next()
			if err == io.EOF {
				break
			}
			if err != nil {
				http.Error(w, "invalid tar: "+err.Error(), http.StatusBadRequest)
				return
			}
		}
	} else {
		var cmd cloudflare.SimpleCommandRequest
		_ = json.NewDecoder(r.Body).Decode(&cmd)
		reqGen = cmd.Generation
	}

	if genStr != "" {
		var parsed int64
		if _, err := io.WriteString(io.Discard, ""); err == nil {
			for _, c := range genStr {
				if c >= '0' && c <= '9' {
					parsed = parsed*10 + int64(c-'0')
				}
			}
			reqGen = parsed
		}
	}

	// Fence evaluation
	if reqGen < fence.acceptedGeneration {
		w.WriteHeader(http.StatusConflict)
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeErrorResponse{
			Error:              "stale_generation",
			Code:               "PREVIEW_STALE_GENERATION",
			Message:            "command generation is superseded",
			AcceptedGeneration: fence.acceptedGeneration,
		})
		return
	}

	if reqGen == fence.acceptedGeneration {
		if fence.acceptedCommand == action && (digest == "" || fence.acceptedDigest == digest) {
			// Idempotent retry
			_ = json.NewEncoder(w).Encode(cloudflare.BridgeRuntimeResponse{
				PreviewID:          previewID,
				Status:             fence.status,
				URL:                fence.url,
				CurrentRevisionID:  &fence.currentRevID,
				AcceptedGeneration: fence.acceptedGeneration,
			})
			return
		}
		// Conflicting command at same generation
		w.WriteHeader(http.StatusConflict)
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeErrorResponse{
			Error:              "generation_conflict",
			Code:               "PREVIEW_GENERATION_CONFLICT",
			Message:            "conflicting command at same generation",
			AcceptedGeneration: fence.acceptedGeneration,
		})
		return
	}

	// Advance fence
	fence.acceptedGeneration = reqGen
	fence.acceptedCommand = action
	fence.acceptedDigest = digest

	switch action {
	case "start":
		rev := r.Header.Get("X-Revision-ID")
		fence.currentRevID = rev
		fence.status = "ready"
		fence.url = "https://bridge.workers.dev/p/" + previewID
		s.logs[previewID] = []string{"server started on port 5173", "ready"}
	case "sync":
		rev := r.Header.Get("X-Target-Revision-ID")
		fence.currentRevID = rev
		fence.status = "ready"
		s.logs[previewID] = append(s.logs[previewID], "synced to "+rev)
	case "reset":
		rev := r.Header.Get("X-Target-Revision-ID")
		fence.currentRevID = rev
		fence.status = "ready"
		s.logs[previewID] = append(s.logs[previewID], "reset completed")
	case "restart":
		fence.status = "ready"
		s.logs[previewID] = append(s.logs[previewID], "restarted")
	case "stop":
		fence.status = "stopped"
		s.logs[previewID] = append(s.logs[previewID], "stopped")
	}

	_ = json.NewEncoder(w).Encode(cloudflare.BridgeRuntimeResponse{
		PreviewID:          previewID,
		Status:             fence.status,
		URL:                fence.url,
		CurrentRevisionID:  &fence.currentRevID,
		AcceptedGeneration: fence.acceptedGeneration,
	})
}

func TestCloudflarePreviewRuntime_LifecycleAndFencing(t *testing.T) {
	mockServer := newMockBridgeServer("test-secret-token")
	ts := httptest.NewServer(mockServer)
	defer ts.Close()

	client := cloudflare.NewBridgeClient(ts.URL, "test-secret-token", ts.Client())
	runtime := cloudflare.NewPreviewRuntime(client, nil)

	ctx := context.Background()
	prvID := uuid.New()
	appID := uuid.New()
	rev1 := uuid.New()
	rev2 := uuid.New()

	files1 := map[string][]byte{
		"package.json": []byte(`{"name":"test"}`),
		"index.ts":     []byte(`console.log("v1");`),
	}
	files2 := map[string][]byte{
		"package.json": []byte(`{"name":"test"}`),
		"index.ts":     []byte(`console.log("v2");`),
	}

	// 1. Start with generation 1
	url, err := runtime.Start(ctx, previews.StartRequest{
		PreviewID:        prvID,
		AppID:            appID,
		TargetRevisionID: rev1,
		Generation:       1,
		Files:            files1,
	})
	if err != nil {
		t.Fatalf("Start failed: %v", err)
	}
	if !strings.Contains(url, prvID.String()) {
		t.Errorf("expected URL containing %s, got %s", prvID, url)
	}

	// 2. Inspect running preview
	state, err := runtime.Inspect(ctx, prvID)
	if err != nil {
		t.Fatalf("Inspect failed: %v", err)
	}
	if state.Status != "ready" {
		t.Errorf("expected status 'ready', got %s", state.Status)
	}
	if state.AcceptedGeneration != 1 {
		t.Errorf("expected generation 1, got %d", state.AcceptedGeneration)
	}
	if state.CurrentRevisionID == nil || *state.CurrentRevisionID != rev1 {
		t.Errorf("expected current rev %s, got %v", rev1, state.CurrentRevisionID)
	}

	// 3. Idempotent retry with same generation 1 and same payload
	urlRetry, err := runtime.Start(ctx, previews.StartRequest{
		PreviewID:        prvID,
		AppID:            appID,
		TargetRevisionID: rev1,
		Generation:       1,
		Files:            files1,
	})
	if err != nil {
		t.Fatalf("Idempotent Start failed: %v", err)
	}
	if urlRetry != url {
		t.Errorf("expected identical URL on idempotent retry, got %s", urlRetry)
	}

	// 4. Conflicting command with same generation 1
	err = runtime.Restart(ctx, previews.RestartRequest{
		PreviewID:  prvID,
		Generation: 1,
	})
	if err == nil || err != previews.ErrGenerationConflict {
		t.Fatalf("expected ErrGenerationConflict on differing command at same generation, got %v", err)
	}

	// 5. Stale generation rejection (generation 0 < accepted generation 1)
	err = runtime.Stop(ctx, previews.StopRequest{
		PreviewID:  prvID,
		Generation: 0,
	})
	if err == nil || err != previews.ErrStaleGeneration {
		t.Fatalf("expected ErrStaleGeneration, got %v", err)
	}

	// 6. Sync to rev2 at generation 2
	err = runtime.SyncRevision(ctx, previews.SyncRevisionRequest{
		PreviewID:        prvID,
		TargetRevisionID: rev2,
		Generation:       2,
		Files:            files2,
	})
	if err != nil {
		t.Fatalf("SyncRevision failed: %v", err)
	}

	state, err = runtime.Inspect(ctx, prvID)
	if err != nil {
		t.Fatalf("Inspect after sync failed: %v", err)
	}
	if state.CurrentRevisionID == nil || *state.CurrentRevisionID != rev2 {
		t.Errorf("expected current rev %s, got %v", rev2, state.CurrentRevisionID)
	}
	if state.AcceptedGeneration != 2 {
		t.Errorf("expected generation 2, got %d", state.AcceptedGeneration)
	}

	// 7. Restart at generation 3
	err = runtime.Restart(ctx, previews.RestartRequest{
		PreviewID:  prvID,
		Generation: 3,
	})
	if err != nil {
		t.Fatalf("Restart failed: %v", err)
	}

	// 8. Reset at generation 4
	err = runtime.Reset(ctx, previews.ResetRequest{
		PreviewID:        prvID,
		TargetRevisionID: rev2,
		Generation:       4,
		Files:            files2,
	})
	if err != nil {
		t.Fatalf("Reset failed: %v", err)
	}

	// 9. Stop at generation 5
	err = runtime.Stop(ctx, previews.StopRequest{
		PreviewID:  prvID,
		Generation: 5,
	})
	if err != nil {
		t.Fatalf("Stop failed: %v", err)
	}

	state, err = runtime.Inspect(ctx, prvID)
	if err != nil {
		t.Fatalf("Inspect after stop failed: %v", err)
	}
	if state.Status != "stopped" {
		t.Errorf("expected status 'stopped', got %s", state.Status)
	}

	// 10. Read logs
	logs, err := runtime.Logs(ctx, prvID)
	if err != nil {
		t.Fatalf("Logs failed: %v", err)
	}
	if len(logs) == 0 {
		t.Errorf("expected non-empty logs")
	}

	// 11. Unauthorized check
	badClient := cloudflare.NewBridgeClient(ts.URL, "wrong-token", ts.Client())
	badRuntime := cloudflare.NewPreviewRuntime(badClient, nil)
	_, err = badRuntime.Inspect(ctx, prvID)
	var provErr *cloudflare.ProviderError
	if !errors.As(err, &provErr) || apperror.GetCode(provErr.Err) != apperror.CodeUnauthorized {
		t.Fatalf("expected unauthorized error with bad token, got %v", err)
	}
}
