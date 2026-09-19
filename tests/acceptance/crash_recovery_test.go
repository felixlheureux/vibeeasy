package acceptance

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

// Scenario 4: Mid-Deployment Worker Crash & Checkpoint Resumption
func TestAcceptance_Scenario4_MidDeploymentWorkerCrashAndResumption(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create app & get sandbox env
	slug := fmt.Sprintf("testboard-crash-%d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "TestBoard Crash Recovery",
		"slug": slug,
	})
	appRes.RequireStatus(t, http.StatusCreated)

	var appData struct {
		ID string `json:"id"`
	}
	appRes.Decode(t, &appData)

	appUUID, err := id.Parse(id.PrefixApp, appData.ID)
	if err != nil {
		t.Fatalf("parse app ID: %v", err)
	}

	env, err := app.Apps.GetEnvironmentByName(ctx, testapp.DevAdminActor(), appUUID, "sandbox")
	if err != nil {
		t.Fatalf("get sandbox environment: %v", err)
	}
	envID := id.Format(id.PrefixEnvironment, env.ID)

	// 2. Upload TestBoard v1 artifact
	v1Archive := loadTestBoardArtifact(t, "v1")
	uploadRes := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID), "application/gzip", v1Archive)
	uploadRes.RequireStatus(t, http.StatusCreated)

	var artData struct {
		ID string `json:"id"`
	}
	uploadRes.Decode(t, &artData)

	// 3. Request deployment
	deployRes := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": artData.ID},
		map[string]string{"Idempotency-Key": "idem-crash-" + id.NewRequestID()},
	)
	deployRes.RequireStatus(t, http.StatusAccepted)

	var deployBody struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
		Deployment struct {
			ID string `json:"id"`
		} `json:"deployment"`
	}
	deployRes.Decode(t, &deployBody)

	opUUID, err := id.Parse(id.PrefixOperation, deployBody.Operation.ID)
	if err != nil {
		t.Fatalf("parse op ID: %v", err)
	}
	depUUID, err := id.Parse(id.PrefixDeployment, deployBody.Deployment.ID)
	if err != nil {
		t.Fatalf("parse dep ID: %v", err)
	}

	// 4. Simulate Worker 1 acquiring lease, executing steps 1 and 2, then crashing
	opsStore := operations.NewStore(app.DB)

	_, _ = app.DB.ExecContext(ctx, "UPDATE operations SET lease_owner = 'crashed-worker-1', lease_generation = 1, status = 'running' WHERE id = ?", opUUID)

	// Step 1: validate_artifact
	_ = opsStore.CheckpointStep(ctx, opUUID, operations.PhaseValidateArtifact, operations.StatusSucceeded, operations.PhaseValidateArtifact, operations.StatusRunning, "crashed-worker-1", 1, nil, nil, nil, nil)
	// Step 2: ensure_database (outputs d1_database_id)
	d1DBID := "d1_crash_test_123"
	_ = opsStore.CheckpointStep(ctx, opUUID, operations.PhaseEnsureDatabase, operations.StatusSucceeded, operations.PhaseEnsureDatabase, operations.StatusRunning, "crashed-worker-1", 1, nil, map[string]any{
		"d1_database_id": d1DBID,
		"database_id":    d1DBID,
	}, nil, nil)
	// Step 3: migrate
	_ = opsStore.CheckpointStep(ctx, opUUID, operations.PhaseMigrate, operations.StatusSucceeded, operations.PhaseMigrate, operations.StatusRunning, "crashed-worker-1", 1, nil, map[string]any{
		"migrations_applied": []string{"0001_initial_notes"},
	}, nil, nil)

	// Worker 1 crashes; Worker 2 acquires operation with generation 2
	_, _ = app.DB.ExecContext(ctx, "UPDATE operations SET lease_owner = 'recovered-worker-2', lease_generation = 2 WHERE id = ?", opUUID)

	// 5. Worker 2 runs workflow execution context
	ec := deployments.ExecutionContext{
		OperationID:     opUUID,
		DeploymentID:    depUUID,
		LeaseOwner:      "recovered-worker-2",
		LeaseGeneration: 2,
	}

	// Execute workflow to completion
	if err := app.WorkflowEngine.Execute(ctx, ec); err != nil {
		t.Fatalf("worker 2 workflow execution: %v", err)
	}

	// 6. Verify operation status is succeeded
	finalOpRes := client.Get(t, fmt.Sprintf("/v1/operations/%s", deployBody.Operation.ID))
	finalOpRes.RequireStatus(t, http.StatusOK)

	var finalOp struct {
		Status string `json:"status"`
	}
	finalOpRes.Decode(t, &finalOp)

	if finalOp.Status != "succeeded" {
		t.Fatalf("expected operation status 'succeeded', got '%s'", finalOp.Status)
	}

	// 7. Verify step 1 and step 2 checkpoints were preserved from Worker 1
	stepsRes := client.Get(t, fmt.Sprintf("/v1/operations/%s/steps", deployBody.Operation.ID))
	stepsRes.RequireStatus(t, http.StatusOK)

	var stepsList struct {
		Data []struct {
			ID     string         `json:"id"`
			Name   string         `json:"name"`
			Status string         `json:"status"`
			Output map[string]any `json:"output"`
		} `json:"data"`
	}
	stepsRes.Decode(t, &stepsList)

	var foundEnsureDB bool
	for _, s := range stepsList.Data {
		if s.Name == "ensure_database" {
			foundEnsureDB = true
			if dbID, _ := s.Output["database_id"].(string); dbID != "d1_crash_test_123" {
				t.Errorf("expected step 1 preserved output database_id 'd1_crash_test_123', got '%s'", dbID)
			}
		}
	}
	if !foundEnsureDB {
		t.Fatalf("expected step 'ensure_database' to be found in checkpoints list, but got %d steps", len(stepsList.Data))
	}
}
