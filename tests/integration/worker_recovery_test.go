package integration

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestDeploySandbox_WorkerCrashAndResumption(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create app and upload artifact
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Crash Recovery App",
		"slug": fmt.Sprintf("crash-app-%d", time.Now().UnixNano()%1000000),
	})
	appRes.RequireStatus(t, http.StatusCreated)

	var createdApp struct {
		ID string `json:"id"`
	}
	appRes.Decode(t, &createdApp)

	appUUID, err := id.Parse(id.PrefixApp, createdApp.ID)
	if err != nil {
		t.Fatalf("parse app ID: %v", err)
	}
	env, err := app.Apps.GetEnvironmentByName(ctx, testapp.DevAdminActor(), appUUID, "sandbox")
	if err != nil {
		t.Fatalf("get sandbox environment: %v", err)
	}
	envID := id.Format(id.PrefixEnvironment, env.ID)

	bundle := testapp.BuildTestArtifactArchive(t, "CREATE TABLE crash_test (id INT PRIMARY KEY);")
	uploadRes := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", createdApp.ID), "application/gzip", bundle.ArchiveBytes)
	uploadRes.RequireStatus(t, http.StatusCreated)

	var artData struct {
		ID string `json:"id"`
	}
	uploadRes.Decode(t, &artData)

	// 2. Request deployment
	deployRes := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": artData.ID},
		map[string]string{"Idempotency-Key": "crash-test-key"},
	)
	deployRes.RequireStatus(t, http.StatusAccepted)

	var deployData struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
		Deployment struct {
			ID string `json:"id"`
		} `json:"deployment"`
	}
	deployRes.Decode(t, &deployData)

	opUUID, err := id.Parse(id.PrefixOperation, deployData.Operation.ID)
	if err != nil {
		t.Fatalf("parse operation ID: %v", err)
	}

	// 3. Simulate crash after Step 3 (migrate):
	// Pre-record Step 1, Step 2, and Step 3 as already succeeded with checkpoint output
	opsStore := operations.NewStore(app.DB)

	_, _ = app.DB.ExecContext(ctx, "UPDATE operations SET lease_owner = 'worker-1', lease_generation = 1, status = 'running' WHERE id = ?", opUUID)

	// Step 1: validate_artifact
	_ = opsStore.CheckpointStep(ctx, opUUID, operations.PhaseValidateArtifact, operations.StatusSucceeded, operations.PhaseValidateArtifact, operations.StatusRunning, "worker-1", 1, nil, nil, nil, nil)
	// Step 2: ensure_database (outputs d1_database_id)
	d1DBID := "d1_fake_crash_recovery_db"
	_ = opsStore.CheckpointStep(ctx, opUUID, operations.PhaseEnsureDatabase, operations.StatusSucceeded, operations.PhaseEnsureDatabase, operations.StatusRunning, "worker-1", 1, nil, map[string]any{
		"d1_database_id": d1DBID,
	}, nil, nil)
	// Step 3: migrate
	step3Time := time.Now().UTC().Add(-5 * time.Minute)
	_ = opsStore.CheckpointStep(ctx, opUUID, operations.PhaseMigrate, operations.StatusSucceeded, operations.PhaseMigrate, operations.StatusRunning, "worker-1", 1, nil, map[string]any{
		"migrations_applied": []string{"0001_init"},
		"checkpoint_at":      step3Time.Format(time.RFC3339),
	}, nil, nil)

	past := time.Now().UTC().Add(-1 * time.Hour)
	_, _ = app.DB.ExecContext(ctx, "UPDATE operations SET lease_owner = 'crashed-worker', lease_expires_at = ?, lease_generation = 1 WHERE id = ?", past, opUUID)

	// 4. Trigger engine recovery and flush outbox so worker consumer recovers via operations.input
	recovered, err := app.Worker.RecoverExpiredBatch(ctx)
	if err != nil {
		t.Fatalf("RecoverExpiredBatch failed: %v", err)
	}
	if recovered < 1 {
		t.Fatalf("expected at least 1 recovered operation, got %d", recovered)
	}

	flushed, err := app.FlushOutbox(ctx)
	if err != nil {
		t.Fatalf("FlushOutbox failed: %v", err)
	}
	if flushed < 1 {
		t.Fatalf("expected at least 1 event flushed, got %d", flushed)
	}

	// Wait for worker consumer to finish execution
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		o := new(operations.Operation)
		_ = app.DB.NewSelect().Model(o).Where("id = ?", opUUID).Scan(ctx)
		if o.Status == operations.StatusSucceeded {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}

	// 5. Assert operation succeeded
	opRes := client.Get(t, fmt.Sprintf("/v1/operations/%s", deployData.Operation.ID))
	opRes.RequireStatus(t, http.StatusOK)

	var finalOp struct {
		Status string `json:"status"`
	}
	opRes.Decode(t, &finalOp)
	if finalOp.Status != "succeeded" {
		t.Fatalf("expected operation status 'succeeded', got '%s'", finalOp.Status)
	}

	// 6. Verify Step 3 checkpoint was preserved and not re-run
	steps, err := opsStore.GetStepRecords(ctx, opUUID)
	if err != nil {
		t.Fatalf("get step records: %v", err)
	}

	var step3Record *operations.OperationStep
	for _, s := range steps {
		if s.Name == operations.PhaseMigrate {
			step3Record = &s
			break
		}
	}
	if step3Record == nil {
		t.Fatal("expected Step 3 (migrate) record to exist")
	}
	if step3Record.Output["checkpoint_at"] != step3Time.Format(time.RFC3339) {
		t.Fatalf("expected Step 3 checkpoint_at to be preserved from initial run, got %v", step3Record.Output["checkpoint_at"])
	}
}
