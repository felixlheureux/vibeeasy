package acceptance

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

// Scenario 1: Initial Sandbox Deployment of TestBoard
func TestAcceptance_Scenario1_SandboxDeployment(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create TestBoard app
	slug := fmt.Sprintf("testboard-%d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "TestBoard",
		"slug": slug,
	})
	appRes.RequireStatus(t, http.StatusCreated)
	appRes.RequireRequestID(t)

	var appData struct {
		ID   string `json:"id"`
		Name string `json:"name"`
		Slug string `json:"slug"`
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

	// 2. Upload compiled TestBoard v1 artifact
	v1Archive := loadTestBoardArtifact(t, "v1")
	uploadRes := client.Post(
		t,
		fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID),
		"application/gzip",
		v1Archive,
	)
	uploadRes.RequireStatus(t, http.StatusCreated)

	var artData struct {
		ID       string `json:"id"`
		Manifest struct {
			Runtime    string `json:"runtime"`
			Entrypoint string `json:"entrypoint"`
		} `json:"manifest"`
	}
	uploadRes.Decode(t, &artData)

	if artData.Manifest.Runtime != "cloudflare-worker" {
		t.Errorf("expected runtime cloudflare-worker, got %s", artData.Manifest.Runtime)
	}
	if artData.Manifest.Entrypoint != "worker/index.js" {
		t.Errorf("expected entrypoint worker/index.js, got %s", artData.Manifest.Entrypoint)
	}

	// 3. Request deployment to sandbox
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
		t.Fatalf("expected operation prefix '%s', got '%s'", id.PrefixOperation, opID)
	}

	// 4. Flush outbox to deliver event to worker
	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatalf("failed to flush outbox: %v", err)
	}

	// 5. Poll operation status until completed
	deadline := time.Now().Add(10 * time.Second)
	var finalOpStatus string
	for time.Now().Before(deadline) {
		opRes := client.Get(t, fmt.Sprintf("/v1/operations/%s", opID))
		opRes.RequireStatus(t, http.StatusOK)

		var opBody struct {
			Status string `json:"status"`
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

	// 6. Verify operation checkpoints
	stepsRes := client.Get(t, fmt.Sprintf("/v1/operations/%s/steps", opID))
	stepsRes.RequireStatus(t, http.StatusOK)

	var stepsList struct {
		Data []struct {
			Name   string `json:"name"`
			Status string `json:"status"`
		} `json:"data"`
	}
	stepsRes.Decode(t, &stepsList)

	requiredSteps := []string{"ensure_database", "migrate", "deploy_worker", "health_check"}
	for _, reqStep := range requiredSteps {
		found := false
		for _, s := range stepsList.Data {
			if s.Name == reqStep && s.Status == "succeeded" {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("expected workflow step %q to be completed with status succeeded", reqStep)
		}
	}
}
