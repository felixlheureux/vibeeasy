package integration

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestAPI_AppsLifecycle(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Validation failure: missing name
	badRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"slug": "no-name-app",
	})
	badRes.RequireStatus(t, http.StatusUnprocessableEntity)

	// 2. Create application successfully
	slug := fmt.Sprintf("test-app-%d", time.Now().UnixNano()%1000000)
	createRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Integration Test App",
		"slug": slug,
	})
	createRes.RequireStatus(t, http.StatusCreated)

	var appData struct {
		ID                 string `json:"id"`
		Object             string `json:"object"`
		Name               string `json:"name"`
		Slug               string `json:"slug"`
		CreatedAt          string `json:"created_at"`
		DefaultEnvironment *struct {
			ID     string `json:"id"`
			Name   string `json:"name"`
			IsBusy bool   `json:"is_busy"`
		} `json:"default_environment"`
	}
	createRes.Decode(t, &appData)

	if !strings.HasPrefix(appData.ID, string(id.PrefixApp)) {
		t.Fatalf("expected app ID to have prefix '%s', got '%s'", id.PrefixApp, appData.ID)
	}
	if appData.Name != "Integration Test App" {
		t.Errorf("expected name 'Integration Test App', got '%s'", appData.Name)
	}
	if appData.Slug != slug {
		t.Errorf("expected slug '%s', got '%s'", slug, appData.Slug)
	}
	if appData.DefaultEnvironment == nil {
		t.Fatalf("expected default_environment in create response, got nil")
	}
	if !strings.HasPrefix(appData.DefaultEnvironment.ID, string(id.PrefixEnvironment)) {
		t.Errorf("expected environment ID prefix '%s', got '%s'", id.PrefixEnvironment, appData.DefaultEnvironment.ID)
	}
	if appData.DefaultEnvironment.Name != "sandbox" {
		t.Errorf("expected environment name 'sandbox', got '%s'", appData.DefaultEnvironment.Name)
	}

	// 2b. Idempotent create: repeating with same Idempotency-Key returns identical app
	idemKey := "idem-create-" + slug
	idemSlug := fmt.Sprintf("idem-app-%d", time.Now().UnixNano()%1000000)
	headers := map[string]string{"Idempotency-Key": idemKey}
	firstIdem := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Idempotent App",
		"slug": idemSlug,
	}, headers)
	firstIdem.RequireStatus(t, http.StatusCreated)

	secondIdem := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Idempotent App",
		"slug": idemSlug,
	}, headers)
	secondIdem.RequireStatus(t, http.StatusCreated)

	var idemData1, idemData2 struct {
		ID string `json:"id"`
	}
	firstIdem.Decode(t, &idemData1)
	secondIdem.Decode(t, &idemData2)
	if idemData1.ID != idemData2.ID {
		t.Errorf("expected idempotent calls to return identical app ID, got %s and %s", idemData1.ID, idemData2.ID)
	}

	// 3. Duplicate slug without matching idempotency key returns 409 Conflict
	dupRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": "Another App",
		"slug": slug,
	})
	dupRes.RequireStatus(t, http.StatusConflict)

	// 4. Get created app by ID
	getRes := client.Get(t, fmt.Sprintf("/v1/apps/%s", appData.ID))
	getRes.RequireStatus(t, http.StatusOK)

	var inspectedApp struct {
		ID   string `json:"id"`
		Name string `json:"name"`
		Slug string `json:"slug"`
	}
	getRes.Decode(t, &inspectedApp)
	if inspectedApp.ID != appData.ID {
		t.Errorf("expected app ID '%s', got '%s'", appData.ID, inspectedApp.ID)
	}

	appUUID, err := id.Parse(id.PrefixApp, appData.ID)
	if err != nil {
		t.Fatalf("parse app ID: %v", err)
	}
	env, err := app.Apps.GetEnvironmentByName(ctx, testapp.DevAdminActor(), appUUID, "sandbox")
	if err != nil {
		t.Fatalf("expected default sandbox environment: %v", err)
	}
	if env.Name != "sandbox" {
		t.Errorf("expected default environment 'sandbox', got '%s'", env.Name)
	}

	// 5. Query non-existent app returns 404
	missingUUID := id.Format(id.PrefixApp, uuid.New())
	missingRes := client.Get(t, fmt.Sprintf("/v1/apps/%s", missingUUID))
	missingRes.RequireStatus(t, http.StatusNotFound)

	// 6. Query with malformed ID prefix returns 422
	invalidIDRes := client.Get(t, "/v1/apps/wsp_01a0acd313117b5e8c160dd0e0")
	invalidIDRes.RequireStatus(t, http.StatusUnprocessableEntity)

	// 7. List apps
	listRes := client.Get(t, "/v1/apps?limit=10")
	listRes.RequireStatus(t, http.StatusOK)

	var listData struct {
		Object  string `json:"object"`
		Data    []any  `json:"data"`
		HasMore bool   `json:"has_more"`
	}
	listRes.Decode(t, &listData)
	if listData.Object != "list" {
		t.Errorf("expected object 'list', got '%s'", listData.Object)
	}
	if len(listData.Data) < 1 {
		t.Errorf("expected at least 1 app in list, got %d", len(listData.Data))
	}
}
