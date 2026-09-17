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

func TestDeploySandbox_HappyPath(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create app
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Deploy Test App",
		"slug": fmt.Sprintf("deploy-app-%d", time.Now().UnixNano()%1000000),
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

	// 2. Upload artifact
	bundle := testapp.BuildTestArtifactArchive(t, "CREATE TABLE items (id SERIAL PRIMARY KEY, title TEXT);")
	uploadRes := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", createdApp.ID), "application/gzip", bundle.ArchiveBytes)
	uploadRes.RequireStatus(t, http.StatusCreated)

	var artData struct {
		ID string `json:"id"`
	}
	uploadRes.Decode(t, &artData)

	// 3. Request deployment with idempotency key
	idempotencyKey := "idem-deploy-" + id.NewRequestID()
	deployRes := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": artData.ID},
		map[string]string{"Idempotency-Key": idempotencyKey},
	)
	deployRes.RequireStatus(t, http.StatusAccepted)

	var deployData struct {
		Operation struct {
			ID     string `json:"id"`
			Status string `json:"status"`
		} `json:"operation"`
		Deployment struct {
			ID     string `json:"id"`
			Status string `json:"status"`
		} `json:"deployment"`
	}
	deployRes.Decode(t, &deployData)

	opID := deployData.Operation.ID
	if !strings.HasPrefix(opID, string(id.PrefixOperation)) {
		t.Fatalf("expected operation ID prefix '%s', got '%s'", id.PrefixOperation, opID)
	}
	if !strings.HasPrefix(deployData.Deployment.ID, string(id.PrefixDeployment)) {
		t.Fatalf("expected deployment ID prefix '%s', got '%s'", id.PrefixDeployment, deployData.Deployment.ID)
	}

	// 4. Flush outbox to deliver message to worker queue
	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatalf("failed to flush outbox: %v", err)
	}

	// 5. Poll operation status until succeeded (or timeout)
	deadline := time.Now().Add(10 * time.Second)
	var finalOpStatus string
	for time.Now().Before(deadline) {
		opRes := client.Get(t, fmt.Sprintf("/v1/operations/%s", opID))
		opRes.RequireStatus(t, http.StatusOK)

		var opBody struct {
			ID           string `json:"id"`
			Status       string `json:"status"`
			CurrentPhase string `json:"current_phase"`
		}
		opRes.Decode(t, &opBody)

		finalOpStatus = opBody.Status
		if opBody.Status == "succeeded" || opBody.Status == "failed" {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}

	if finalOpStatus != "succeeded" {
		t.Fatalf("expected operation status 'succeeded', got '%s'", finalOpStatus)
	}

	// 6. Inspect step checkpoints
	stepsRes := client.Get(t, fmt.Sprintf("/v1/operations/%s/steps", opID))
	stepsRes.RequireStatus(t, http.StatusOK)

	var stepsList struct {
		Data []struct {
			StepName string `json:"step_name"`
			Status   string `json:"status"`
		} `json:"data"`
	}
	stepsRes.Decode(t, &stepsList)

	if len(stepsList.Data) < 7 {
		t.Fatalf("expected at least 7 workflow steps recorded, got %d", len(stepsList.Data))
	}
	for _, step := range stepsList.Data {
		if step.Status != "succeeded" {
			t.Errorf("step %s had status %s, expected succeeded", step.StepName, step.Status)
		}
	}
}

func TestDeploySandbox_IdempotentRetry(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create app and upload artifact
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Idempotent App",
		"slug": fmt.Sprintf("idempotent-app-%d", time.Now().UnixNano()%1000000),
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

	bundle := testapp.BuildTestArtifactArchive(t, "")
	artRes := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID), "application/gzip", bundle.ArchiveBytes)
	artRes.RequireStatus(t, http.StatusCreated)

	var artData struct {
		ID string `json:"id"`
	}
	artRes.Decode(t, &artData)

	// 2. First deploy request
	idempotencyKey := "k-idempotent-deploy-1"
	headers := map[string]string{"Idempotency-Key": idempotencyKey}
	deployPayload := map[string]any{"artifact_id": artData.ID}

	res1 := client.PostJSON(t, fmt.Sprintf("/v1/environments/%s/deploy", envID), deployPayload, headers)
	res1.RequireStatus(t, http.StatusAccepted)

	var body1 struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	res1.Decode(t, &body1)

	// 3. Immediate duplicate deploy request with identical key while operation is pending/running
	res2 := client.PostJSON(t, fmt.Sprintf("/v1/environments/%s/deploy", envID), deployPayload, headers)
	res2.RequireStatus(t, http.StatusAccepted)

	var body2 struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	res2.Decode(t, &body2)

	// Invariant: duplicate request MUST return exact same operation ID, NOT 409 Environment Busy!
	if body1.Operation.ID != body2.Operation.ID {
		t.Fatalf("expected identical operation ID '%s' on idempotent retry, got '%s'", body1.Operation.ID, body2.Operation.ID)
	}
}
