package acceptance

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/testapp"
)

// Scenario 3: Runtime Error Diagnosis via logs.search & Remediation
func TestAcceptance_Scenario3_RuntimeErrorDiagnosisAndRemediation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create app & get sandbox env
	slug := fmt.Sprintf("testboard-diag-%d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "TestBoard Diag",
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

	// 2. Upload & Deploy broken artifact
	brokenArchive := loadTestBoardArtifact(t, "broken")
	uploadRes := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID), "application/gzip", brokenArchive)
	uploadRes.RequireStatus(t, http.StatusCreated)

	var artData struct {
		ID string `json:"id"`
	}
	uploadRes.Decode(t, &artData)

	deployRes := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": artData.ID},
		map[string]string{"Idempotency-Key": "idem-broken-" + id.NewRequestID()},
	)
	deployRes.RequireStatus(t, http.StatusAccepted)

	var deployBody struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	deployRes.Decode(t, &deployBody)

	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatalf("flush outbox: %v", err)
	}
	pollOperationSuccess(t, client, deployBody.Operation.ID, 10*time.Second)

	// 3. Simulate runtime error event recorded by Cloudflare
	crashMessage := "RUNTIME_CRASH: Note title is empty and unhandled null-pointer occurred in notes handler"
	app.Cloudflare.AddLog(cloudflare.LogEntry{
		AppID:     appData.ID,
		EnvName:   "sandbox",
		Timestamp: time.Now().UTC(),
		Level:     "error",
		Message:   crashMessage,
		RequestID: "req_" + id.NewRequestID(),
	})

	// 4. Agent diagnoses failure using logs search endpoint
	logsRes := client.Get(t, fmt.Sprintf("/v1/logs?app_id=%s&level=error", appData.ID))
	logsRes.RequireStatus(t, http.StatusOK)

	var logResults struct {
		Object string `json:"object"`
		Data   []struct {
			Level   string `json:"level"`
			Message string `json:"message"`
			EnvName string `json:"env_name"`
		} `json:"data"`
	}
	logsRes.Decode(t, &logResults)

	if len(logResults.Data) == 0 {
		t.Fatalf("expected error logs to be found, got 0")
	}

	foundCrash := false
	for _, l := range logResults.Data {
		if strings.Contains(l.Message, "RUNTIME_CRASH") {
			foundCrash = true
			if l.Level != "error" {
				t.Errorf("expected level error, got %s", l.Level)
			}
			break
		}
	}
	if !foundCrash {
		t.Errorf("expected to find crash message in logs, got %v", logResults.Data)
	}

	// 5. Agent remediates bug by deploying fixed v1 artifact
	fixedArchive := loadTestBoardArtifact(t, "v1")
	fixUploadRes := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID), "application/gzip", fixedArchive)
	fixUploadRes.RequireStatus(t, http.StatusCreated)

	var fixArt struct {
		ID string `json:"id"`
	}
	fixUploadRes.Decode(t, &fixArt)

	fixDeployRes := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": fixArt.ID},
		map[string]string{"Idempotency-Key": "idem-fixed-" + id.NewRequestID()},
	)
	fixDeployRes.RequireStatus(t, http.StatusAccepted)

	var fixDeploy struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	fixDeployRes.Decode(t, &fixDeploy)

	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatalf("flush outbox fix: %v", err)
	}
	pollOperationSuccess(t, client, fixDeploy.Operation.ID, 10*time.Second)

	// 6. Verify healthy state log recorded
	app.Cloudflare.AddLog(cloudflare.LogEntry{
		AppID:     appData.ID,
		EnvName:   "sandbox",
		Timestamp: time.Now().UTC(),
		Level:     "info",
		Message:   "GET /health status=200 duration=1.2ms",
	})

	infoLogsRes := client.Get(t, fmt.Sprintf("/v1/logs?app_id=%s&level=info", appData.ID))
	infoLogsRes.RequireStatus(t, http.StatusOK)
}
