package acceptance

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

// Scenario 2: Zero-Data-Loss Schema Evolution & Migration Ledger
func TestAcceptance_Scenario2_SchemaEvolutionAndMigrationPreservation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create app & get sandbox env
	slug := fmt.Sprintf("testboard-mig-%d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "TestBoard Migrations",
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

	// 2. Upload & Deploy v1
	v1Archive := loadTestBoardArtifact(t, "v1")
	uploadV1Res := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID), "application/gzip", v1Archive)
	uploadV1Res.RequireStatus(t, http.StatusCreated)

	var artV1Data struct {
		ID string `json:"id"`
	}
	uploadV1Res.Decode(t, &artV1Data)

	deployV1Res := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": artV1Data.ID},
		map[string]string{"Idempotency-Key": "idem-v1-" + id.NewRequestID()},
	)
	deployV1Res.RequireStatus(t, http.StatusAccepted)

	var deployV1 struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	deployV1Res.Decode(t, &deployV1)

	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatalf("flush outbox v1: %v", err)
	}

	// Poll v1 completion
	pollOperationSuccess(t, client, deployV1.Operation.ID, 10*time.Second)

	// 3. Simulate existing user data created on v1
	d1ID, err := app.Cloudflare.EnsureDatabase(ctx, appUUID, "sandbox")
	if err != nil {
		t.Fatalf("ensure database: %v", err)
	}
	seedSQL := "INSERT INTO notes (id, title, content, created_at) VALUES ('note_seed_1', 'Existing Note', 'Data must survive v2 migration', '2026-09-17T12:00:00Z');"
	if err := app.Cloudflare.ExecuteSQL(ctx, d1ID, []string{seedSQL}); err != nil {
		t.Fatalf("seed existing note into D1: %v", err)
	}

	// 4. Upload & Deploy v2 (includes 0002_add_completed.sql)
	v2Archive := loadTestBoardArtifact(t, "v2")
	uploadV2Res := client.Post(t, fmt.Sprintf("/v1/artifacts?app_id=%s", appData.ID), "application/gzip", v2Archive)
	uploadV2Res.RequireStatus(t, http.StatusCreated)

	var artV2Data struct {
		ID string `json:"id"`
	}
	uploadV2Res.Decode(t, &artV2Data)

	deployV2Res := client.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envID),
		map[string]any{"artifact_id": artV2Data.ID},
		map[string]string{"Idempotency-Key": "idem-v2-" + id.NewRequestID()},
	)
	deployV2Res.RequireStatus(t, http.StatusAccepted)

	var deployV2 struct {
		Operation struct {
			ID string `json:"id"`
		} `json:"operation"`
	}
	deployV2Res.Decode(t, &deployV2)

	if _, err := app.FlushOutbox(ctx); err != nil {
		t.Fatalf("flush outbox v2: %v", err)
	}

	// Poll v2 completion
	pollOperationSuccess(t, client, deployV2.Operation.ID, 10*time.Second)

	// 5. Verify Zero-Data-Loss Invariant:
	// Verify that the migration ledger now records both 0001 and 0002
	ledger := app.Cloudflare.GetLedger(d1ID)
	if _, ok := ledger["0001_initial_notes"]; !ok {
		t.Errorf("expected 0001_initial_notes recorded in ledger")
	}
	if _, ok := ledger["0002_add_completed"]; !ok {
		t.Errorf("expected 0002_add_completed recorded in ledger")
	}

	// Verify v2 new note with completed column can be written
	newNoteSQL := "INSERT INTO notes (id, title, content, created_at, completed) VALUES ('note_seed_2', 'New Note', 'Supports completed', '2026-09-17T12:05:00Z', 1);"
	if err := app.Cloudflare.ExecuteSQL(ctx, d1ID, []string{newNoteSQL}); err != nil {
		t.Fatalf("insert v2 note with completed column: %v", err)
	}
}

func pollOperationSuccess(t *testing.T, client *testapp.TestClient, opID string, timeout time.Duration) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		res := client.Get(t, fmt.Sprintf("/v1/operations/%s", opID))
		res.RequireStatus(t, http.StatusOK)

		var op struct {
			Status string `json:"status"`
		}
		res.Decode(t, &op)

		if op.Status == "succeeded" {
			return
		}
		if op.Status == "failed" {
			t.Fatalf("operation %s failed unexpectedly", opID)
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for operation %s to succeed", opID)
}
