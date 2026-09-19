package integration

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

type previewStatusResult struct {
	ID                string  `json:"id"`
	Status            string  `json:"status"`
	DesiredRevisionID *string `json:"desired_revision_id"`
	CurrentRevisionID *string `json:"current_revision_id"`
	URL               *string `json:"url"`
}

func waitForPreviewStatus(t *testing.T, client *testapp.TestClient, previewID string, expectedStatus string, timeout time.Duration) previewStatusResult {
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
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for preview %s to reach status %s", previewID, expectedStatus)
	return previewStatusResult{}
}

func TestIntegration_PreviewLifecycle(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create test application
	appName := fmt.Sprintf("Preview App %d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": appName,
		"slug": fmt.Sprintf("preview-app-%d", time.Now().UnixNano()%1000000),
	})
	appRes.RequireStatus(t, http.StatusCreated)

	var appData struct {
		ID string `json:"id"`
	}
	appRes.Decode(t, &appData)
	appID := appData.ID

	// 2. Commit rev_1 to source workspace
	idempKeyRev1 := fmt.Sprintf("idemp_rev1_%d", time.Now().UnixNano())
	rev1Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"message": "Initial code for preview",
		"operations": []map[string]any{
			{
				"type":    "create",
				"path":    "src/index.ts",
				"content": `export const version = "v1";`,
			},
		},
	}, map[string]string{
		"Idempotency-Key": idempKeyRev1,
	})
	rev1Res.RequireStatus(t, http.StatusCreated)

	var rev1Data struct {
		RevisionID string `json:"revision_id"`
	}
	rev1Res.Decode(t, &rev1Data)
	rev1ID := rev1Data.RevisionID

	// 3. Start preview targeting rev_1
	idempKeyStart := fmt.Sprintf("idemp_start_%d", time.Now().UnixNano())
	startRes := client.PostJSON(t, "/v1/previews", map[string]any{
		"app_id":      appID,
		"revision_id": rev1ID,
	}, map[string]string{
		"Idempotency-Key": idempKeyStart,
	})
	startRes.RequireStatus(t, http.StatusAccepted)

	var startOpData struct {
		ID     string `json:"id"`
		Status string `json:"status"`
	}
	startRes.Decode(t, &startOpData)

	if !strings.HasPrefix(startOpData.ID, id.PrefixOperation) {
		t.Fatalf("expected operation ID to have prefix %s, got %s", id.PrefixOperation, startOpData.ID)
	}

	// Flush outbox to trigger background worker execution
	_, err = app.FlushOutbox(ctx)
	if err != nil {
		t.Fatalf("failed to flush outbox: %v", err)
	}

	// Inspect preview by app
	var previewID string
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		inspectByAppRes := client.Get(t, fmt.Sprintf("/v1/apps/%s/preview", appID))
		if inspectByAppRes.StatusCode == http.StatusOK {
			var prvData previewStatusResult
			inspectByAppRes.Decode(t, &prvData)
			if prvData.Status == "ready" {
				previewID = prvData.ID
				break
			}
		}
		time.Sleep(50 * time.Millisecond)
	}

	if previewID == "" {
		t.Fatalf("expected preview to be ready for app %s", appID)
	}

	if !strings.HasPrefix(previewID, id.PrefixPreview) {
		t.Fatalf("expected preview ID to have prefix %s, got %s", id.PrefixPreview, previewID)
	}

	// Verify runtime state matches rev_1
	prvData := waitForPreviewStatus(t, client, previewID, "ready", 3*time.Second)
	if prvData.CurrentRevisionID == nil || *prvData.CurrentRevisionID != rev1ID {
		t.Fatalf("expected current revision %s, got %v", rev1ID, prvData.CurrentRevisionID)
	}
	if prvData.DesiredRevisionID == nil || *prvData.DesiredRevisionID != rev1ID {
		t.Fatalf("expected desired revision %s, got %v", rev1ID, prvData.DesiredRevisionID)
	}

	// 4. Advance source workspace with rev_2
	idempKeyRev2 := fmt.Sprintf("idemp_rev2_%d", time.Now().UnixNano())
	rev2Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"base_revision_id": rev1ID,
		"message":          "Second change",
		"operations": []map[string]any{
			{
				"type":    "modify",
				"path":    "src/index.ts",
				"content": `export const version = "v2";`,
			},
		},
	}, map[string]string{
		"Idempotency-Key": idempKeyRev2,
	})
	rev2Res.RequireStatus(t, http.StatusCreated)

	var rev2Data struct {
		RevisionID string `json:"revision_id"`
	}
	rev2Res.Decode(t, &rev2Data)
	rev2ID := rev2Data.RevisionID

	// Verify preview is STILL pinned to rev_1 (source edit != preview execution)
	inspectAfterRev2 := client.Get(t, fmt.Sprintf("/v1/previews/%s", previewID))
	inspectAfterRev2.RequireStatus(t, http.StatusOK)
	inspectAfterRev2.Decode(t, &prvData)

	if *prvData.CurrentRevisionID != rev1ID {
		t.Fatalf("preview unexpectedly advanced to newer revision without explicit retargeting; expected %s, got %s", rev1ID, *prvData.CurrentRevisionID)
	}
	if *prvData.DesiredRevisionID != rev1ID {
		t.Fatalf("preview desired revision unexpectedly changed; expected %s, got %s", rev1ID, *prvData.DesiredRevisionID)
	}

	// 5. Test preview.start on already-active preview returns PREVIEW_CONFLICT
	badStartRes := client.PostJSON(t, "/v1/previews", map[string]any{
		"app_id":      appID,
		"revision_id": rev2ID,
	}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_start_conflict_%d", time.Now().UnixNano()),
	})
	badStartRes.RequireStatus(t, http.StatusConflict)

	var conflictErr struct {
		Error struct {
			Code        string   `json:"code"`
			NextActions []string `json:"next_actions"`
		} `json:"error"`
	}
	badStartRes.Decode(t, &conflictErr)
	if conflictErr.Error.Code != "PREVIEW_CONFLICT" {
		t.Fatalf("expected error code PREVIEW_CONFLICT, got %s", conflictErr.Error.Code)
	}
	hasSetRevision := false
	for _, a := range conflictErr.Error.NextActions {
		if a == "preview.set_revision" {
			hasSetRevision = true
		}
	}
	if !hasSetRevision {
		t.Fatalf("expected preview.set_revision in next_actions, got %v", conflictErr.Error.NextActions)
	}

	// 6. Explicitly retarget preview to rev_2
	idempKeySetRev := fmt.Sprintf("idemp_set_rev_%d", time.Now().UnixNano())
	setRevRes := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", previewID), map[string]any{
		"revision_id": rev2ID,
	}, map[string]string{
		"Idempotency-Key": idempKeySetRev,
	})
	setRevRes.RequireStatus(t, http.StatusAccepted)

	// Idempotent replay of same target mutation
	setRevReplayRes := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", previewID), map[string]any{
		"revision_id": rev2ID,
	}, map[string]string{
		"Idempotency-Key": idempKeySetRev,
	})
	setRevReplayRes.RequireStatus(t, http.StatusAccepted)

	// Flush outbox to trigger sync_preview execution
	_, _ = app.FlushOutbox(ctx)

	// Verify preview has converged to rev_2
	prvData = waitForPreviewStatus(t, client, previewID, "ready", 3*time.Second)

	if prvData.CurrentRevisionID == nil || *prvData.CurrentRevisionID != rev2ID {
		t.Fatalf("expected current revision to converge to rev_2 (%s), got %v", rev2ID, prvData.CurrentRevisionID)
	}
	if prvData.DesiredRevisionID == nil || *prvData.DesiredRevisionID != rev2ID {
		t.Fatalf("expected desired revision to be rev_2 (%s), got %v", rev2ID, prvData.DesiredRevisionID)
	}

	// 7. Test preview.reset
	resetRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/reset", previewID), map[string]any{}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_reset_%d", time.Now().UnixNano()),
	})
	resetRes.RequireStatus(t, http.StatusAccepted)
	_, _ = app.FlushOutbox(ctx)

	prvData = waitForPreviewStatus(t, client, previewID, "ready", 3*time.Second)
	if *prvData.CurrentRevisionID != rev2ID {
		t.Fatalf("expected current revision rev_2 preserved across reset, got %v", prvData.CurrentRevisionID)
	}

	// 8. Test preview.restart on active preview
	restartRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", previewID), map[string]any{}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_restart_%d", time.Now().UnixNano()),
	})
	restartRes.RequireStatus(t, http.StatusAccepted)
	_, _ = app.FlushOutbox(ctx)

	prvData = waitForPreviewStatus(t, client, previewID, "ready", 3*time.Second)

	// 9. Test preview.stop
	stopRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/stop", previewID), map[string]any{}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_stop_%d", time.Now().UnixNano()),
	})
	stopRes.RequireStatus(t, http.StatusAccepted)
	_, _ = app.FlushOutbox(ctx)

	prvData = waitForPreviewStatus(t, client, previewID, "stopped", 3*time.Second)

	// 10. Test preview.restart on stopped preview must return PREVIEW_CONFLICT
	badRestartRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", previewID), map[string]any{}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_bad_restart_%d", time.Now().UnixNano()),
	})
	badRestartRes.RequireStatus(t, http.StatusConflict)

	// 11. Test preview.start resumes stopped preview
	resumeRes := client.PostJSON(t, "/v1/previews", map[string]any{
		"app_id":      appID,
		"revision_id": rev2ID,
	}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_resume_%d", time.Now().UnixNano()),
	})
	resumeRes.RequireStatus(t, http.StatusAccepted)
	_, _ = app.FlushOutbox(ctx)

	prvData = waitForPreviewStatus(t, client, previewID, "ready", 3*time.Second)

	// 12. Test runtime failure isolation: failure in preview runtime leaves source workspace intact
	app.PreviewRuntime.SetGlobalError("simulated provider crash")

	idempKeyRev3 := fmt.Sprintf("idemp_rev3_%d", time.Now().UnixNano())
	rev3Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"base_revision_id": rev2ID,
		"message":          "Advance source to v3",
		"operations": []map[string]any{
			{
				"type":    "modify",
				"path":    "src/index.ts",
				"content": `export const version = "v3";`,
			},
		},
	}, map[string]string{
		"Idempotency-Key": idempKeyRev3,
	})
	rev3Res.RequireStatus(t, http.StatusCreated)

	var rev3Data struct {
		RevisionID string `json:"revision_id"`
	}
	rev3Res.Decode(t, &rev3Data)
	rev3ID := rev3Data.RevisionID

	setRev3Res := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", previewID), map[string]any{
		"revision_id": rev3ID,
	}, map[string]string{
		"Idempotency-Key": fmt.Sprintf("idemp_fail_%d", time.Now().UnixNano()),
	})
	setRev3Res.RequireStatus(t, http.StatusAccepted)

	_, _ = app.FlushOutbox(ctx)

	prvData = waitForPreviewStatus(t, client, previewID, "error", 3*time.Second)

	// Verify source workspace is completely intact and readable at rev_3
	srcReadRes := client.Get(t, fmt.Sprintf("/v1/sources/%s/revisions/%s/files?path=src/index.ts", appID, rev3ID))
	srcReadRes.RequireStatus(t, http.StatusOK)

	var srcContent struct {
		Content string `json:"content"`
	}
	srcReadRes.Decode(t, &srcContent)
	if srcContent.Content != `export const version = "v3";` {
		t.Fatalf("expected source content to be intact at v3, got %s", srcContent.Content)
	}
}
