package integration

import (
	"context"
	"fmt"
	"net/http"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/previews"
	"github.com/vibeeasy/platform/internal/testapp"
)

func strPtr(s string) *string {
	return &s
}

func TestIntegration_PreviewHardening(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// Helper to create test app and initial revision
	setupAppAndRevision := func(prefix string) (string, string) {
		appRes := client.PostJSON(t, "/v1/apps", map[string]any{
			"name": fmt.Sprintf("%s App %d", prefix, time.Now().UnixNano()%1000000),
			"slug": fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano()%1000000),
		})
		appRes.RequireStatus(t, http.StatusCreated)
		var a struct {
			ID string `json:"id"`
		}
		appRes.Decode(t, &a)

		revRes := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", a.ID), map[string]any{
			"message": "Initial commit",
			"operations": []map[string]any{
				{
					"type":    "create",
					"path":    "src/index.ts",
					"content": `export const version = "v1";`,
				},
			},
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("idemp_rev1_%d", time.Now().UnixNano()),
		})
		revRes.RequireStatus(t, http.StatusCreated)
		var r struct {
			RevisionID string `json:"revision_id"`
		}
		revRes.Decode(t, &r)

		return a.ID, r.RevisionID
	}

	t.Run("Concurrent initial preview creation", func(t *testing.T) {
		appID, revID := setupAppAndRevision("init-race")

		var wg sync.WaitGroup
		results := make(chan int, 2)

		for i := 0; i < 2; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				res := client.PostJSON(t, "/v1/previews", map[string]any{
					"app_id":      appID,
					"revision_id": revID,
				}, map[string]string{
					"Idempotency-Key": fmt.Sprintf("init_race_%d", idx),
				})
				results <- res.StatusCode
			}(i)
		}

		wg.Wait()
		close(results)

		statusCounts := make(map[int]int)
		for st := range results {
			statusCounts[st]++
		}

		if statusCounts[http.StatusAccepted] != 1 {
			t.Fatalf("expected exactly 1 Accepted, got %v", statusCounts)
		}
		if statusCounts[http.StatusConflict] != 1 {
			t.Fatalf("expected exactly 1 Conflict, got %v", statusCounts)
		}

		// Verify exactly 1 row in DB
		appUUID, err := id.Parse(id.PrefixApp, appID)
		if err != nil {
			t.Fatalf("parse appID: %v", err)
		}
		count, err := app.DB.NewSelect().Table("previews").Where("app_id = ?", appUUID).Count(ctx)
		if err != nil {
			t.Fatalf("count previews: %v", err)
		}
		if count != 1 {
			t.Fatalf("expected exactly 1 preview row, got %d", count)
		}
	})

	t.Run("Reject set_revision and reset while initial preview is starting", func(t *testing.T) {
		appID, revID := setupAppAndRevision("starting-guard")

		// Create preview in starting status without running worker
		startRes := client.PostJSON(t, "/v1/previews", map[string]any{
			"app_id":      appID,
			"revision_id": revID,
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("start_guard_%d", time.Now().UnixNano()),
		})
		startRes.RequireStatus(t, http.StatusAccepted)

		var prv struct {
			ID string `json:"id"`
		}
		appRes := client.Get(t, fmt.Sprintf("/v1/apps/%s/preview", appID))
		appRes.RequireStatus(t, http.StatusOK)
		appRes.Decode(t, &prv)

		// Try set_revision while still starting
		setRevRes := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", prv.ID), map[string]any{
			"revision_id": revID,
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("set_while_starting_%d", time.Now().UnixNano()),
		})
		setRevRes.RequireStatus(t, http.StatusConflict)

		var setRevErr struct {
			Error struct {
				Code        string   `json:"code"`
				NextActions []string `json:"next_actions"`
			} `json:"error"`
		}
		setRevRes.Decode(t, &setRevErr)
		if setRevErr.Error.Code != "PREVIEW_CONFLICT" {
			t.Fatalf("expected PREVIEW_CONFLICT, got %s", setRevErr.Error.Code)
		}
		if len(setRevErr.Error.NextActions) == 0 || setRevErr.Error.NextActions[0] != "preview.inspect" {
			t.Fatalf("expected next_actions ['preview.inspect'], got %v", setRevErr.Error.NextActions)
		}

		// Try reset while still starting
		resetRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/reset", prv.ID), map[string]any{}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("reset_while_starting_%d", time.Now().UnixNano()),
		})
		resetRes.RequireStatus(t, http.StatusConflict)
	})

	t.Run("Restart with current != desired produces stable PREVIEW_NOT_CONVERGED", func(t *testing.T) {
		appID, rev1ID := setupAppAndRevision("converge-test")

		// Advance to rev_2
		rev2Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
			"base_revision_id": rev1ID,
			"message":          "Second commit",
			"operations": []map[string]any{
				{
					"type":    "modify",
					"path":    "src/index.ts",
					"content": `export const version = "v2";`,
				},
			},
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("rev2_%d", time.Now().UnixNano()),
		})
		rev2Res.RequireStatus(t, http.StatusCreated)
		var r2 struct {
			RevisionID string `json:"revision_id"`
		}
		rev2Res.Decode(t, &r2)
		rev2ID := r2.RevisionID

		// Start preview at rev1 and flush
		startRes := client.PostJSON(t, "/v1/previews", map[string]any{
			"app_id":      appID,
			"revision_id": rev1ID,
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("start_conv_%d", time.Now().UnixNano()),
		})
		startRes.RequireStatus(t, http.StatusAccepted)
		_, _ = app.FlushOutbox(ctx)

		var initPrv previewStatusResult
		initAppRes := client.Get(t, fmt.Sprintf("/v1/apps/%s/preview", appID))
		initAppRes.RequireStatus(t, http.StatusOK)
		initAppRes.Decode(t, &initPrv)

		prvData := waitForPreviewStatus(t, client, initPrv.ID, "ready", 3*time.Second)

		// Set target to rev_2 but simulate sync failure so current=rev1, desired=rev2, status=error
		app.PreviewRuntime.SetGlobalError("simulated sync failure")
		setRevRes := client.PutJSON(t, fmt.Sprintf("/v1/previews/%s/target", prvData.ID), map[string]any{
			"revision_id": rev2ID,
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("fail_sync_%d", time.Now().UnixNano()),
		})
		setRevRes.RequireStatus(t, http.StatusAccepted)
		_, _ = app.FlushOutbox(ctx)

		prvData = waitForPreviewStatus(t, client, prvData.ID, "error", 3*time.Second)

		// Clear simulated failure
		app.PreviewRuntime.SetGlobalError("")

		// Restart preview
		restartRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", prvData.ID), map[string]any{}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("restart_unconverged_%d", time.Now().UnixNano()),
		})
		restartRes.RequireStatus(t, http.StatusAccepted)
		_, _ = app.FlushOutbox(ctx)

		var restartOp struct {
			ID string `json:"id"`
		}
		restartRes.Decode(t, &restartOp)
		restartOpUUID, err := id.Parse(id.PrefixOperation, restartOp.ID)
		if err != nil {
			t.Fatalf("parse restartOp ID: %v", err)
		}

		deadline := time.Now().Add(3 * time.Second)
		for time.Now().Before(deadline) {
			o := new(operations.Operation)
			_ = app.DB.NewSelect().Model(o).Where("id = ?", restartOpUUID).Scan(ctx)
			if o.Status == operations.StatusSucceeded {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}

		// Inspect DB row directly
		prvUUID, err := id.Parse(id.PrefixPreview, prvData.ID)
		if err != nil {
			t.Fatalf("parse preview ID: %v", err)
		}
		p := new(previews.Preview)
		err = app.DB.NewSelect().Model(p).Where("id = ?", prvUUID).Scan(ctx)
		if err != nil {
			t.Fatalf("scan preview: %v", err)
		}

		rev1UUID, _ := id.Parse(id.PrefixRevision, rev1ID)
		rev2UUID, _ := id.Parse(id.PrefixRevision, rev2ID)

		if p.Status != previews.StatusError {
			t.Fatalf("expected status 'error' because current != desired, got %s", p.Status)
		}
		if p.CurrentRevisionID == nil || *p.CurrentRevisionID != rev1UUID {
			t.Fatalf("expected current_revision_id to remain rev1, got %v", p.CurrentRevisionID)
		}
		if p.DesiredRevisionID == nil || *p.DesiredRevisionID != rev2UUID {
			t.Fatalf("expected desired_revision_id to remain rev2, got %v", p.DesiredRevisionID)
		}
		if p.LastErrorCode == nil || *p.LastErrorCode != "PREVIEW_NOT_CONVERGED" {
			val := "<nil>"
			if p.LastErrorCode != nil {
				val = *p.LastErrorCode
			}
			t.Fatalf("expected last_error_code 'PREVIEW_NOT_CONVERGED', got '%s'", val)
		}
	})

	t.Run("Stop-without-session fence survival", func(t *testing.T) {
		fakePrvID := uuid.New()

		// Call Stop without an active session
		err := app.PreviewRuntime.Stop(ctx, previews.StopRequest{
			PreviewID:  fakePrvID,
			Generation: 5,
		})
		if err != nil {
			t.Fatalf("Stop without session failed: %v", err)
		}

		// Inspect should show accepted generation 5 and status stopped
		state, err := app.PreviewRuntime.Inspect(ctx, fakePrvID)
		if err != nil {
			t.Fatalf("Inspect failed: %v", err)
		}
		if state.AcceptedGeneration != 5 {
			t.Fatalf("expected accepted generation 5, got %d", state.AcceptedGeneration)
		}
		if state.Status != previews.StatusStopped {
			t.Fatalf("expected status stopped, got %s", state.Status)
		}

		// An older start (gen 4) must fail with ErrStaleGeneration
		_, err = app.PreviewRuntime.Start(ctx, previews.StartRequest{
			PreviewID:        fakePrvID,
			AppID:            uuid.New(),
			TargetRevisionID: uuid.New(),
			Generation:       4,
		})
		if err != previews.ErrStaleGeneration {
			t.Fatalf("expected ErrStaleGeneration, got %v", err)
		}
	})

	t.Run("Superseded operation -> cancelled", func(t *testing.T) {
		appID, revID := setupAppAndRevision("stale-gen")
		appUUID, _ := id.Parse(id.PrefixApp, appID)
		revUUID, _ := id.Parse(id.PrefixRevision, revID)

		var wspID uuid.UUID
		_ = app.DB.NewSelect().Table("apps").Column("workspace_id").Where("id = ?", appUUID).Scan(ctx, &wspID)
		var envID uuid.UUID
		_ = app.DB.NewSelect().Table("environments").Column("id").Where("app_id = ? AND name = 'sandbox'", appUUID).Scan(ctx, &envID)
		var srcWsID uuid.UUID
		_ = app.DB.NewSelect().Table("source_workspaces").Column("id").Where("app_id = ?", appUUID).Scan(ctx, &srcWsID)

		// Manually insert an operation with generation 1
		opID, _ := uuid.NewV7()
		prvID, _ := uuid.NewV7()

		// Advance runtime fence to generation 2
		_ = app.PreviewRuntime.Stop(ctx, previews.StopRequest{
			PreviewID:  prvID,
			Generation: 2,
		})

		op := &operations.Operation{
			ID:              opID,
			Type:            previews.OperationTypeStart,
			WorkspaceID:     wspID,
			AppID:           appUUID,
			EnvironmentID:   envID,
			Status:          operations.StatusRunning,
			CurrentPhase:    operations.PhaseInitialized,
			RequestedBy:     "usr_test",
			RequestedAt:     time.Now().UTC(),
			LeaseOwner:      strPtr("worker-test"),
			LeaseGeneration: 1,
			Input: map[string]any{
				"preview_id":         prvID.String(),
				"generation":         int64(1), // stale generation
				"target_revision_id": revUUID.String(),
			},
		}
		_, err := app.DB.NewInsert().Model(op).Exec(ctx)
		if err != nil {
			t.Fatalf("insert op: %v", err)
		}

		// Create dummy preview row
		prv := &previews.Preview{
			ID:                prvID,
			AppID:             appUUID,
			SourceWorkspaceID: srcWsID,
			DesiredRevisionID: &revUUID,
			Status:            previews.StatusStarting,
			AccessPolicy:      previews.AccessPolicyPrivate,
			SyncGeneration:    2,
		}
		_, _ = app.DB.NewInsert().Model(prv).Exec(ctx)

		// Execute start with stale generation
		err = app.PreviewWorkflowEngine.ExecuteStart(ctx, opID, op.Input, "worker-test", 1)
		if err != nil {
			t.Fatalf("expected ExecuteStart to handle ErrStaleGeneration gracefully, got: %v", err)
		}

		// Operation must be marked cancelled with output.superseded = true
		fetchedOp := new(operations.Operation)
		_ = app.DB.NewSelect().Model(fetchedOp).Where("id = ?", opID).Scan(ctx)
		if fetchedOp.Status != operations.StatusCancelled {
			t.Fatalf("expected op status 'cancelled', got %s", fetchedOp.Status)
		}
	})

	t.Run("Idempotency replay after state change", func(t *testing.T) {
		appID, revID := setupAppAndRevision("idemp-replay")

		startRes := client.PostJSON(t, "/v1/previews", map[string]any{
			"app_id":      appID,
			"revision_id": revID,
		}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("start_idemp_%d", time.Now().UnixNano()),
		})
		startRes.RequireStatus(t, http.StatusAccepted)
		_, _ = app.FlushOutbox(ctx)

		var initPrv previewStatusResult
		initAppRes := client.Get(t, fmt.Sprintf("/v1/apps/%s/preview", appID))
		initAppRes.RequireStatus(t, http.StatusOK)
		initAppRes.Decode(t, &initPrv)

		prvData := waitForPreviewStatus(t, client, initPrv.ID, "ready", 3*time.Second)

		// 1. Restart on active preview with idempotency key
		idempKey := fmt.Sprintf("idemp_restart_%d", time.Now().UnixNano())
		restart1 := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", prvData.ID), map[string]any{}, map[string]string{
			"Idempotency-Key": idempKey,
		})
		restart1.RequireStatus(t, http.StatusAccepted)
		var op1 struct {
			ID string `json:"id"`
		}
		restart1.Decode(t, &op1)

		// 2. Stop the preview so state is now 'stopped'
		stopRes := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/stop", prvData.ID), map[string]any{}, map[string]string{
			"Idempotency-Key": fmt.Sprintf("idemp_stop_%d", time.Now().UnixNano()),
		})
		stopRes.RequireStatus(t, http.StatusAccepted)
		_, _ = app.FlushOutbox(ctx)

		waitForPreviewStatus(t, client, prvData.ID, "stopped", 3*time.Second)

		// 3. Replay previous restart request with same idempotency key
		// Even though preview is now stopped, idempotent replay must succeed returning original op1
		restartReplay := client.PostJSON(t, fmt.Sprintf("/v1/previews/%s/restart", prvData.ID), map[string]any{}, map[string]string{
			"Idempotency-Key": idempKey,
		})
		restartReplay.RequireStatus(t, http.StatusAccepted)
		var opReplay struct {
			ID string `json:"id"`
		}
		restartReplay.Decode(t, &opReplay)
		if opReplay.ID != op1.ID {
			t.Fatalf("expected replayed op ID %s, got %s", op1.ID, opReplay.ID)
		}
	})

	t.Run("Deterministic worker recovery from operations.input", func(t *testing.T) {
		appID, revID := setupAppAndRevision("recovery-input")
		appUUID, _ := id.Parse(id.PrefixApp, appID)
		revUUID, _ := id.Parse(id.PrefixRevision, revID)

		var wspID uuid.UUID
		_ = app.DB.NewSelect().Table("apps").Column("workspace_id").Where("id = ?", appUUID).Scan(ctx, &wspID)
		var envID uuid.UUID
		_ = app.DB.NewSelect().Table("environments").Column("id").Where("app_id = ? AND name = 'sandbox'", appUUID).Scan(ctx, &envID)
		var srcWsID uuid.UUID
		_ = app.DB.NewSelect().Table("source_workspaces").Column("id").Where("app_id = ?", appUUID).Scan(ctx, &srcWsID)

		// 1. Create preview and preview operation in running status with expired lease
		prvUUID, _ := uuid.NewV7()
		prvOpUUID, _ := uuid.NewV7()
		past := time.Now().UTC().Add(-1 * time.Hour)

		prvOp := &operations.Operation{
			ID:              prvOpUUID,
			Type:            previews.OperationTypeStart,
			WorkspaceID:     wspID,
			AppID:           appUUID,
			EnvironmentID:   envID,
			Status:          operations.StatusRunning,
			CurrentPhase:    operations.PhaseInitialized,
			RequestedBy:     "usr_test",
			RequestedAt:     past,
			LeaseOwner:      strPtr("crashed-worker"),
			LeaseExpiresAt:  &past,
			LeaseGeneration: 1,
			Input: map[string]any{
				"preview_id":         prvUUID.String(),
				"generation":         int64(1),
				"target_revision_id": revUUID.String(),
			},
		}
		_, err = app.DB.NewInsert().Model(prvOp).Exec(ctx)
		if err != nil {
			t.Fatalf("insert prvOp: %v", err)
		}

		prv := &previews.Preview{
			ID:                prvUUID,
			AppID:             appUUID,
			SourceWorkspaceID: srcWsID,
			DesiredRevisionID: &revUUID,
			Status:            previews.StatusStarting,
			AccessPolicy:      previews.AccessPolicyPrivate,
			SyncGeneration:    1,
		}
		_, err = app.DB.NewInsert().Model(prv).Exec(ctx)
		if err != nil {
			t.Fatalf("insert prv: %v", err)
		}

		// 2. Trigger batch recovery
		recoveredCount, err := app.Worker.RecoverExpiredBatch(ctx)
		if err != nil {
			t.Fatalf("RecoverExpiredBatch failed: %v", err)
		}
		if recoveredCount < 1 {
			t.Fatalf("expected at least 1 recovered operation, got %d", recoveredCount)
		}

		// 3. Flush outbox to trigger execution of wake-up events
		flushed, err := app.FlushOutbox(ctx)
		if err != nil {
			t.Fatalf("FlushOutbox failed: %v", err)
		}
		if flushed < 1 {
			t.Fatalf("expected at least 1 event flushed, got %d", flushed)
		}

		// 4. Verify preview operation succeeded using operations.input
		deadline := time.Now().Add(5 * time.Second)
		for time.Now().Before(deadline) {
			pOp := new(operations.Operation)
			_ = app.DB.NewSelect().Model(pOp).Where("id = ?", prvOpUUID).Scan(ctx)
			if pOp.Status == operations.StatusSucceeded {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}

		finalPrvOp := new(operations.Operation)
		_ = app.DB.NewSelect().Model(finalPrvOp).Where("id = ?", prvOpUUID).Scan(ctx)
		if finalPrvOp.Status != operations.StatusSucceeded {
			t.Fatalf("expected recovered preview op to succeed, got %s (err: %v)", finalPrvOp.Status, finalPrvOp.ErrorMessage)
		}
	})
}
