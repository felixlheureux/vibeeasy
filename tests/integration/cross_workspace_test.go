package integration

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestDeploySandbox_CrossWorkspaceIsolation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	// 1. Workspace A & User A
	wspA_UUID, err := testapp.SeedWorkspace(ctx, app.DB, "Workspace Alpha", "wsp-alpha-"+uuid.New().String()[:8])
	if err != nil {
		t.Fatalf("seed workspace A: %v", err)
	}
	wspA_ID := id.Format(id.PrefixWorkspace, wspA_UUID)
	userA_ID := id.Format(id.PrefixUser, uuid.New())
	actorA := testapp.NewWorkspaceActor(wspA_ID, userA_ID, "admin")
	clientA := app.ClientAs(actorA)

	// 2. Workspace B & User B
	wspB_UUID, err := testapp.SeedWorkspace(ctx, app.DB, "Workspace Beta", "wsp-beta-"+uuid.New().String()[:8])
	if err != nil {
		t.Fatalf("seed workspace B: %v", err)
	}
	wspB_ID := id.Format(id.PrefixWorkspace, wspB_UUID)
	userB_ID := id.Format(id.PrefixUser, uuid.New())
	actorB := testapp.NewWorkspaceActor(wspB_ID, userB_ID, "admin")
	clientB := app.ClientAs(actorB)

	// 3. User A creates App A in Workspace A
	appRes := clientA.PostJSON(t, "/v1/apps", map[string]any{
		"name": "App Alpha",
		"slug": fmt.Sprintf("app-alpha-%d", time.Now().UnixNano()%1000000),
	})
	appRes.RequireStatus(t, http.StatusCreated)

	var appAData struct {
		ID string `json:"id"`
	}
	appRes.Decode(t, &appAData)

	// Fetch environment of App A
	appA_UUID, err := id.Parse(id.PrefixApp, appAData.ID)
	if err != nil {
		t.Fatalf("parse app A ID: %v", err)
	}
	envA, err := app.Apps.GetEnvironmentByName(ctx, actorA, appA_UUID, "sandbox")
	if err != nil {
		t.Fatalf("get sandbox environment for App A: %v", err)
	}
	envA_ID := id.Format(id.PrefixEnvironment, envA.ID)

	// 4. User B attempts to inspect App A
	// Must return 404 Not Found without disclosing App A's existence
	bInspectRes := clientB.Get(t, fmt.Sprintf("/v1/apps/%s", appAData.ID))
	bInspectRes.RequireStatus(t, http.StatusNotFound)

	// 5. User B attempts to deploy App A's environment
	// Must return 404 Not Found
	bDeployRes := clientB.PostJSON(
		t,
		fmt.Sprintf("/v1/environments/%s/deploy", envA_ID),
		map[string]any{"artifact_id": "art_01a0acd3131a7a0e8a6bf08a5b"},
		map[string]string{"Idempotency-Key": "cross-wsp-key"},
	)
	bDeployRes.RequireStatus(t, http.StatusNotFound)
}
