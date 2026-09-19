package contract

import (
	"archive/tar"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/previews"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

type bridgeMockState struct {
	mu     sync.Mutex
	fences map[string]*mockPreviewFence
}

type mockPreviewFence struct {
	previewID          string
	acceptedGeneration int64
	acceptedCommand    string
	acceptedDigest     string
	currentRevisionID  string
	previewToken       string
	status             string
	url                string
}

func newBridgeMock() *bridgeMockState {
	return &bridgeMockState{
		fences: make(map[string]*mockPreviewFence),
	}
}

func (s *bridgeMockState) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Worker-fronted preview URL: /p/:token/*
	if strings.HasPrefix(r.URL.Path, "/p/") {
		token := strings.TrimPrefix(r.URL.Path, "/p/")
		token = strings.Split(token, "/")[0]

		s.mu.Lock()
		var found *mockPreviewFence
		for _, f := range s.fences {
			if f.previewToken == token {
				found = f
				break
			}
		}
		s.mu.Unlock()

		if found == nil || found.status != "ready" {
			http.Error(w, "not ready", http.StatusServiceUnavailable)
			return
		}

		if strings.HasSuffix(r.URL.Path, "/health") {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]string{
				"status": "healthy",
				"app":    "testboard",
			})
			return
		}

		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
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
		fence = &mockPreviewFence{
			previewID:          previewID,
			acceptedGeneration: 0,
			previewToken:       "tok_" + previewID,
			status:             "pending",
		}
		s.fences[previewID] = fence
	}

	if r.Method == http.MethodGet && len(parts) == 3 {
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeRuntimeResponse{
			PreviewID:          previewID,
			Status:             fence.status,
			URL:                fence.url,
			CurrentRevisionID:  &fence.currentRevisionID,
			AcceptedGeneration: fence.acceptedGeneration,
		})
		return
	}

	if r.Method == http.MethodGet && len(parts) == 4 && parts[3] == "logs" {
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeLogsResponse{
			PreviewID: previewID,
			Logs:      []string{"mock server active"},
		})
		return
	}

	action := parts[3]
	genStr := r.Header.Get("X-Preview-Generation")
	var reqGen int64
	var digest string

	if action == "start" || action == "sync" || action == "reset" {
		digest = r.Header.Get("X-Snapshot-Digest")
		gr, err := gzip.NewReader(r.Body)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		tr := tar.NewReader(gr)
		for {
			_, err := tr.Next()
			if err == io.EOF {
				break
			}
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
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
		for _, c := range genStr {
			if c >= '0' && c <= '9' {
				parsed = parsed*10 + int64(c-'0')
			}
		}
		reqGen = parsed
	}

	if reqGen < fence.acceptedGeneration {
		w.WriteHeader(http.StatusConflict)
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeErrorResponse{
			Error:              "stale_generation",
			Code:               "PREVIEW_STALE_GENERATION",
			Message:            "stale command",
			AcceptedGeneration: fence.acceptedGeneration,
		})
		return
	}

	if reqGen == fence.acceptedGeneration {
		if fence.acceptedCommand == action && (digest == "" || fence.acceptedDigest == digest) {
			_ = json.NewEncoder(w).Encode(cloudflare.BridgeRuntimeResponse{
				PreviewID:          previewID,
				Status:             fence.status,
				URL:                fence.url,
				CurrentRevisionID:  &fence.currentRevisionID,
				AcceptedGeneration: fence.acceptedGeneration,
			})
			return
		}
		w.WriteHeader(http.StatusConflict)
		_ = json.NewEncoder(w).Encode(cloudflare.BridgeErrorResponse{
			Error:              "generation_conflict",
			Code:               "PREVIEW_GENERATION_CONFLICT",
			Message:            "conflicting command at same generation",
			AcceptedGeneration: fence.acceptedGeneration,
		})
		return
	}

	fence.acceptedGeneration = reqGen
	fence.acceptedCommand = action
	fence.acceptedDigest = digest

	switch action {
	case "start":
		fence.currentRevisionID = r.Header.Get("X-Revision-ID")
		fence.status = "ready"
		fence.url = "http://" + r.Host + "/p/" + fence.previewToken
	case "sync":
		fence.currentRevisionID = r.Header.Get("X-Target-Revision-ID")
		fence.status = "ready"
	case "reset":
		fence.currentRevisionID = r.Header.Get("X-Target-Revision-ID")
		fence.status = "ready"
	case "restart":
		fence.status = "ready"
	case "stop":
		fence.status = "stopped"
	}

	_ = json.NewEncoder(w).Encode(cloudflare.BridgeRuntimeResponse{
		PreviewID:          previewID,
		Status:             fence.status,
		URL:                fence.url,
		CurrentRevisionID:  &fence.currentRevisionID,
		AcceptedGeneration: fence.acceptedGeneration,
	})
}

func TestContract_CloudflareSandboxPreviewRuntime(t *testing.T) {
	var bridgeURL string
	var bridgeToken string
	var client *http.Client

	if os.Getenv("VIBEEASY_CLOUD_TESTS") == "true" && os.Getenv("CF_SANDBOX_BRIDGE_URL") != "" {
		bridgeURL = os.Getenv("CF_SANDBOX_BRIDGE_URL")
		bridgeToken = os.Getenv("CF_SANDBOX_BRIDGE_TOKEN")
		client = &http.Client{Timeout: 60 * time.Second}
	} else {
		mock := newBridgeMock()
		ts := httptest.NewServer(mock)
		defer ts.Close()
		bridgeURL = ts.URL
		bridgeToken = "contract-test-token"
		client = ts.Client()
	}

	bridgeClient := cloudflare.NewBridgeClient(bridgeURL, bridgeToken, client)
	runtime := cloudflare.NewPreviewRuntime(bridgeClient, nil)

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	previewID := uuid.New()
	appID := uuid.New()
	rev1 := uuid.New()
	rev2 := uuid.New()

	files1 := map[string][]byte{
		"package.json": []byte(`{"name":"testboard"}`),
		"src/app.ts":   []byte(`console.log("v1");`),
	}
	files2 := map[string][]byte{
		"package.json": []byte(`{"name":"testboard"}`),
		"src/app.ts":   []byte(`console.log("v2");`),
	}

	// 1. Start generation 1
	url, err := runtime.Start(ctx, previews.StartRequest{
		PreviewID:        previewID,
		AppID:            appID,
		TargetRevisionID: rev1,
		Generation:       1,
		Files:            files1,
	})
	if err != nil {
		t.Fatalf("Start failed: %v", err)
	}
	if url == "" {
		t.Fatalf("expected non-empty preview URL")
	}

	// 2. Inspect
	state, err := runtime.Inspect(ctx, previewID)
	if err != nil {
		t.Fatalf("Inspect failed: %v", err)
	}
	if state.Status != "ready" {
		t.Errorf("expected ready status, got %s", state.Status)
	}
	if state.AcceptedGeneration != 1 {
		t.Errorf("expected generation 1, got %d", state.AcceptedGeneration)
	}

	// 3. Sync generation 2
	err = runtime.SyncRevision(ctx, previews.SyncRevisionRequest{
		PreviewID:        previewID,
		TargetRevisionID: rev2,
		Generation:       2,
		Files:            files2,
	})
	if err != nil {
		t.Fatalf("SyncRevision failed: %v", err)
	}

	state, err = runtime.Inspect(ctx, previewID)
	if err != nil {
		t.Fatalf("Inspect after sync failed: %v", err)
	}
	if state.CurrentRevisionID == nil || *state.CurrentRevisionID != rev2 {
		t.Errorf("expected rev2, got %v", state.CurrentRevisionID)
	}

	// 4. Stale command rejection (gen 1 < gen 2)
	err = runtime.Stop(ctx, previews.StopRequest{
		PreviewID:  previewID,
		Generation: 1,
	})
	if err == nil || err != previews.ErrStaleGeneration {
		t.Fatalf("expected ErrStaleGeneration on stale command, got %v", err)
	}

	// 5. Restart generation 3
	err = runtime.Restart(ctx, previews.RestartRequest{
		PreviewID:  previewID,
		Generation: 3,
	})
	if err != nil {
		t.Fatalf("Restart failed: %v", err)
	}

	// 6. Reset generation 4
	err = runtime.Reset(ctx, previews.ResetRequest{
		PreviewID:        previewID,
		TargetRevisionID: rev2,
		Generation:       4,
		Files:            files2,
	})
	if err != nil {
		t.Fatalf("Reset failed: %v", err)
	}

	// 7. Stop generation 5
	err = runtime.Stop(ctx, previews.StopRequest{
		PreviewID:  previewID,
		Generation: 5,
	})
	if err != nil {
		t.Fatalf("Stop failed: %v", err)
	}

	state, err = runtime.Inspect(ctx, previewID)
	if err != nil {
		t.Fatalf("Inspect after stop failed: %v", err)
	}
	if state.Status != "stopped" {
		t.Errorf("expected stopped status, got %s", state.Status)
	}
}
