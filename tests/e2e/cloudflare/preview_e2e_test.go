package cloudflare_test

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/testapp"
)

type previewStatusResult struct {
	ID                string  `json:"id"`
	Status            string  `json:"status"`
	DesiredRevisionID *string `json:"desired_revision_id"`
	CurrentRevisionID *string `json:"current_revision_id"`
	URL               *string `json:"url"`
}

type operationStatusResult struct {
	ID        string  `json:"id"`
	Status    string  `json:"status"`
	ErrorCode *string `json:"error_code"`
}

func loadTestBoardSourceActions(t *testing.T) []map[string]any {
	t.Helper()
	testboardDir, err := filepath.Abs(filepath.Join("..", "..", "..", "apps", "testboard"))
	if err != nil {
		t.Fatalf("resolve testboard dir: %v", err)
	}

	var actions []map[string]any
	err = filepath.WalkDir(testboardDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			name := d.Name()
			if name == "node_modules" || name == "dist" || name == ".data" || name == ".git" || name == ".wrangler" {
				return filepath.SkipDir
			}
			return nil
		}

		// Skip generated tarball archives or non-source files
		if strings.HasSuffix(path, ".tar.gz") || strings.HasSuffix(path, ".sqlite") {
			return nil
		}

		relPath, err := filepath.Rel(testboardDir, path)
		if err != nil {
			return err
		}

		content, err := os.ReadFile(path)
		if err != nil {
			return err
		}

		actions = append(actions, map[string]any{
			"type":    "create",
			"path":    relPath,
			"content": string(content),
		})
		return nil
	})

	if err != nil {
		t.Fatalf("read testboard files: %v", err)
	}
	if len(actions) == 0 {
		t.Fatalf("no testboard source files found in %s", testboardDir)
	}
	return actions
}

func waitForOperationSuccess(t *testing.T, client *testapp.TestClient, opID string, timeout time.Duration) operationStatusResult {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		res := client.Get(t, fmt.Sprintf("/v1/operations/%s", opID))
		if res.StatusCode == http.StatusOK {
			var body operationStatusResult
			res.Decode(t, &body)
			if body.Status == "succeeded" {
				return body
			}
			if body.Status == "failed" || body.Status == "cancelled" {
				t.Fatalf("operation %s unexpectedly reached terminal status %s (code: %v)", opID, body.Status, body.ErrorCode)
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for operation %s to succeed within %v", opID, timeout)
	return operationStatusResult{}
}

func waitForPreviewState(t *testing.T, client *testapp.TestClient, previewID string, expectedStatus string, timeout time.Duration) previewStatusResult {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		res := client.Get(t, fmt.Sprintf("/v1/previews/%s", previewID))
		if res.StatusCode == http.StatusOK {
			var body previewStatusResult
			res.Decode(t, &body)
			if body.Status == expectedStatus {
				return body
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for preview %s to reach status %s", previewID, expectedStatus)
	return previewStatusResult{}
}

// Exercise the real Hono/D1 API, not Vite's HTML fallback.
func previewNotes(t *testing.T, ctx context.Context, url, method string, body io.Reader) []map[string]any {
	t.Helper()
	req, err := http.NewRequestWithContext(ctx, method, url+"/api/notes", body)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		t.Fatalf("notes API: HTTP %d", resp.StatusCode)
	}
	if method == http.MethodPost {
		return nil
	}
	var notes []map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&notes); err != nil {
		t.Fatal(err)
	}
	return notes
}

func TestE2E_RealCloudPreviewLifecycle(t *testing.T) {
	if os.Getenv("VIBEEASY_CLOUD_TESTS") != "true" {
		t.Skip("skipping real-cloud preview E2E test: VIBEEASY_CLOUD_TESTS is not set to true")
	}

	bridgeURL := os.Getenv("CF_SANDBOX_BRIDGE_URL")
	bridgeToken := os.Getenv("CF_SANDBOX_BRIDGE_TOKEN")
	if bridgeURL == "" {
		t.Skip("CF_SANDBOX_BRIDGE_URL is not configured; skipping live Cloudflare E2E test")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	// 1. Initialize platform with real CloudflarePreviewRuntime
	bridgeClient := cloudflare.NewBridgeClient(bridgeURL, bridgeToken, &http.Client{Timeout: 90 * time.Second})
	realRuntime := cloudflare.NewPreviewRuntime(bridgeClient, nil)

	app, err := testapp.NewApp(ctx, sharedHarness, testapp.WithPreviewRuntime(realRuntime))
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 2. Step 1: Create test application
	appName := fmt.Sprintf("E2E Cloud TestBoard %d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": appName,
		"slug": fmt.Sprintf("e2e-testboard-%d", time.Now().UnixNano()%1000000),
	}, map[string]string{"Idempotency-Key": "create-app"})
	appRes.RequireStatus(t, http.StatusCreated)

	var appData struct {
		ID string `json:"id"`
	}
	appRes.Decode(t, &appData)
	appID := appData.ID

	// 3. Commit TestBoard source code to create rev_1
	tbActions := loadTestBoardSourceActions(t)
	rev1Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"message":    "Initial TestBoard source commit",
		"operations": tbActions,
	}, map[string]string{"Idempotency-Key": "initial-source"})
	rev1Res.RequireStatus(t, http.StatusCreated)

	var rev1Data struct {
		RevisionID string `json:"revision_id"`
	}
	rev1Res.Decode(t, &rev1Data)
	rev1ID := rev1Data.RevisionID

	// 4. Step 2: Start preview targeting rev_1
	idempKeyStart := fmt.Sprintf("idemp_e2e_start_%d", time.Now().UnixNano())
	startRes := client.PostJSON(t, "/v1/previews", map[string]any{
		"app_id":      appID,
		"revision_id": rev1ID,
	}, map[string]string{
		"Idempotency-Key": idempKeyStart,
	})
	startRes.RequireStatus(t, http.StatusAccepted)

	var startOpData struct {
		ID string `json:"id"`
	}
	startRes.Decode(t, &startOpData)
	opID := startOpData.ID

	// Flush outbox to trigger background worker
	_, err = app.FlushOutbox(ctx)
	if err != nil {
		t.Fatalf("flush outbox error: %v", err)
	}

	// 5. Step 3: Wait for operation to complete
	waitForOperationSuccess(t, client, opID, 3*time.Minute)

	// 6. Step 4: Inspect preview by app
	inspectRes := client.Get(t, fmt.Sprintf("/v1/apps/%s/preview", appID))
	inspectRes.RequireStatus(t, http.StatusOK)
	var prv previewStatusResult
	inspectRes.Decode(t, &prv)

	if prv.Status != "ready" {
		t.Fatalf("expected preview status ready, got %s", prv.Status)
	}
	if prv.CurrentRevisionID == nil || *prv.CurrentRevisionID != rev1ID {
		t.Fatalf("expected current_revision_id = %s, got %v", rev1ID, prv.CurrentRevisionID)
	}
	if prv.URL == nil || *prv.URL == "" {
		t.Fatalf("expected non-empty preview URL")
	}
	previewID := prv.ID
	previewURL := *prv.URL

	// 7. Step 5: Probe real preview URL
	probeReq, err := http.NewRequestWithContext(ctx, http.MethodGet, previewURL+"/health", nil)
	if err != nil {
		t.Fatalf("create health request: %v", err)
	}
	probeResp, err := http.DefaultClient.Do(probeReq)
	if err != nil {
		t.Fatalf("health probe to real preview URL failed: %v", err)
	}
	probeResp.Body.Close()
	if probeResp.StatusCode != http.StatusOK {
		t.Fatalf("expected HTTP 200 from preview /health, got %d", probeResp.StatusCode)
	}

	// 8. Prove source edit does NOT execute
	rev2Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"message":          "Add test comment without preview retarget",
		"base_revision_id": rev1ID,
		"operations": []map[string]any{
			{
				"type":    "create",
				"path":    "README.md",
				"content": "# TestBoard Preview Evolution\n",
			},
		},
	}, map[string]string{"Idempotency-Key": "edit-source"})
	rev2Res.RequireStatus(t, http.StatusCreated)
	var rev2Data struct {
		RevisionID string `json:"revision_id"`
	}
	rev2Res.Decode(t, &rev2Data)
	rev2ID := rev2Data.RevisionID

	// Verify preview still serves rev_1
	prvStillRev1 := waitForPreviewState(t, client, previewID, "ready", 5*time.Second)
	if *prvStillRev1.CurrentRevisionID != rev1ID || *prvStillRev1.DesiredRevisionID != rev1ID {
		t.Fatalf("preview prematurely retargeted: expected rev_1 (%s), got current=%v desired=%v", rev1ID, prvStillRev1.CurrentRevisionID, prvStillRev1.DesiredRevisionID)
	}

	// 9. Explicit retarget E2E: preview.set_revision(rev_2)
	idempKeySync := fmt.Sprintf("idemp_e2e_sync_%d", time.Now().UnixNano())
	syncRes := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", previewID), map[string]any{
		"revision_id": rev2ID,
	}, map[string]string{
		"Idempotency-Key": idempKeySync,
	})
	syncRes.RequireStatus(t, http.StatusAccepted)

	var syncOpData struct {
		ID string `json:"id"`
	}
	syncRes.Decode(t, &syncOpData)
	_, _ = app.FlushOutbox(ctx)
	waitForOperationSuccess(t, client, syncOpData.ID, 3*time.Minute)

	prvRev2 := waitForPreviewState(t, client, previewID, "ready", 10*time.Second)
	if *prvRev2.CurrentRevisionID != rev2ID {
		t.Fatalf("expected current_revision_id = %s, got %v", rev2ID, prvRev2.CurrentRevisionID)
	}

	// 10. Restart must preserve actual local D1 data.
	previewNotes(t, ctx, previewURL, http.MethodPost, strings.NewReader(`{"title":"Preserve across restart"}`))
	beforeRestart := previewNotes(t, ctx, previewURL, http.MethodGet, nil)
	if len(beforeRestart) != 1 {
		t.Fatalf("expected one note, got %v", beforeRestart)
	}

	// Restart E2E
	restartRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", previewID), map[string]any{}, map[string]string{"Idempotency-Key": "restartRes"})
	restartRes.RequireStatus(t, http.StatusAccepted)
	var restartOp struct {
		ID string `json:"id"`
	}
	restartRes.Decode(t, &restartOp)
	_, _ = app.FlushOutbox(ctx)
	waitForOperationSuccess(t, client, restartOp.ID, 2*time.Minute)

	afterRestart := previewNotes(t, ctx, previewURL, http.MethodGet, nil)
	if len(afterRestart) != 1 || afterRestart[0]["id"] != beforeRestart[0]["id"] {
		t.Fatalf("restart lost note: %v", afterRestart)
	}

	// 11. Reset E2E
	resetRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/reset", previewID), map[string]any{}, map[string]string{"Idempotency-Key": "resetRes"})
	resetRes.RequireStatus(t, http.StatusAccepted)
	var resetOp struct {
		ID string `json:"id"`
	}
	resetRes.Decode(t, &resetOp)
	_, _ = app.FlushOutbox(ctx)
	waitForOperationSuccess(t, client, resetOp.ID, 3*time.Minute)

	if notes := previewNotes(t, ctx, previewURL, http.MethodGet, nil); len(notes) != 0 {
		t.Fatalf("reset retained notes: %v", notes)
	}

	// 12. Stop / Resume E2E
	stopRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/stop", previewID), map[string]any{}, map[string]string{"Idempotency-Key": "stopRes"})
	stopRes.RequireStatus(t, http.StatusAccepted)
	var stopOp struct {
		ID string `json:"id"`
	}
	stopRes.Decode(t, &stopOp)
	_, _ = app.FlushOutbox(ctx)
	waitForOperationSuccess(t, client, stopOp.ID, 1*time.Minute)

	stoppedPrv := waitForPreviewState(t, client, previewID, "stopped", 10*time.Second)
	if stoppedPrv.Status != "stopped" {
		t.Fatalf("expected preview to be stopped, got %s", stoppedPrv.Status)
	}

	// Attempt restart while stopped -> expect 409 conflict
	conflictRestartRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", previewID), map[string]any{}, map[string]string{"Idempotency-Key": "conflictRestartRes"})
	conflictRestartRes.RequireStatus(t, http.StatusConflict)

	// Resume via start
	resumeRes := client.PostJSON(t, "/v1/previews", map[string]any{
		"app_id":      appID,
		"revision_id": rev2ID,
	}, map[string]string{"Idempotency-Key": "resume"})
	resumeRes.RequireStatus(t, http.StatusAccepted)
	var resumeOp struct {
		ID string `json:"id"`
	}
	resumeRes.Decode(t, &resumeOp)
	_, _ = app.FlushOutbox(ctx)
	waitForOperationSuccess(t, client, resumeOp.ID, 3*time.Minute)

	resumedPrv := waitForPreviewState(t, client, previewID, "ready", 10*time.Second)
	if resumedPrv.Status != "ready" {
		t.Fatalf("expected resumed preview to be ready, got %s", resumedPrv.Status)
	}

	// 13. Idempotency replay E2E
	dupSyncRes := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", previewID), map[string]any{
		"revision_id": rev2ID,
	}, map[string]string{
		"Idempotency-Key": idempKeySync,
	})
	dupSyncRes.RequireStatus(t, http.StatusAccepted)
	var dupSyncOp struct {
		ID string `json:"id"`
	}
	dupSyncRes.Decode(t, &dupSyncOp)
	if dupSyncOp.ID != syncOpData.ID {
		t.Fatalf("idempotency violated: expected same operation %s, got %s", syncOpData.ID, dupSyncOp.ID)
	}
}
