package http_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/labstack/echo/v5"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

func setupTestServer(t *testing.T) (*platformHTTP.Server, *bun.DB, uuid.UUID, string) {
	t.Helper()

	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}

	ctx := context.Background()

	wspUUID := identity.DevWorkspaceUUID
	wspPrefixed := identity.DevWorkspaceID

	// Ensure workspace exists without deleting developer's existing data
	_, err = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'DevWsp', ?) ON CONFLICT (id) DO NOTHING", wspUUID, "wsp-"+wspUUID.String()[:8])
	if err != nil {
		t.Fatalf("ensure workspace: %v", err)
	}

	server := platformHTTP.NewServer(platformHTTP.Config{
		Port:           8080,
		IsDev:          true,
		AllowedOrigins: []string{"http://localhost:5173"},
	})

	return server, db, wspUUID, wspPrefixed
}

func TestHTTP_RequestIDAndPanics(t *testing.T) {
	server := platformHTTP.NewServer(platformHTTP.Config{
		Port:  8080,
		IsDev: true,
	})

	server.Echo.GET("/test-panic", func(c *echo.Context) error {
		panic("critical unexpected database corruption")
	})

	server.Echo.GET("/test-apperror", func(c *echo.Context) error {
		return apperror.New(apperror.CodeEnvironmentBusy, "A deployment is already running.").
			WithDetails(map[string]any{"active_operation_id": "op_test123"})
	})

	// 1. Test unhandled panic returns 500 and Request-Id, shielding panic text
	req := httptest.NewRequest(http.MethodGet, "/test-panic", nil)
	rec := httptest.NewRecorder()
	server.Echo.ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Errorf("expected status 500 for panic, got %d", rec.Code)
	}

	reqID := rec.Header().Get("Request-Id")
	if !strings.HasPrefix(reqID, "req_") {
		t.Errorf("expected Request-Id to start with req_, got %q", reqID)
	}

	body := rec.Body.String()
	if strings.Contains(body, "critical unexpected database corruption") {
		t.Errorf("panic text was leaked to response: %s", body)
	}

	var errResp platformHTTP.ErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &errResp); err != nil {
		t.Fatalf("failed to decode JSON error response: %v", err)
	}
	if errResp.Error.Type != "api_error" || errResp.Error.Code != "INTERNAL" {
		t.Errorf("unexpected error payload: %+v", errResp.Error)
	}

	// 2. Test mapped apperror returns 409 and next_actions
	req = httptest.NewRequest(http.MethodGet, "/test-apperror", nil)
	rec = httptest.NewRecorder()
	server.Echo.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Errorf("expected status 409 for ENVIRONMENT_BUSY, got %d", rec.Code)
	}

	if err := json.Unmarshal(rec.Body.Bytes(), &errResp); err != nil {
		t.Fatalf("failed to decode JSON error response: %v", err)
	}
	if errResp.Error.Type != "conflict_error" || errResp.Error.Code != "ENVIRONMENT_BUSY" {
		t.Errorf("unexpected error payload: %+v", errResp.Error)
	}
	if len(errResp.Error.NextActions) == 0 || errResp.Error.NextActions[0] != "operations.get" {
		t.Errorf("expected next_actions ['operations.get'], got %+v", errResp.Error.NextActions)
	}
}

func TestHTTP_ValidationFormatting(t *testing.T) {
	server := platformHTTP.NewServer(platformHTTP.Config{Port: 8080, IsDev: true})

	type SampleRequest struct {
		Name string `json:"name" validate:"required,min=3"`
	}

	server.Echo.POST("/test-validate", func(c *echo.Context) error {
		var req SampleRequest
		if err := c.Bind(&req); err != nil {
			return err
		}
		if err := c.Validate(&req); err != nil {
			return err
		}
		return c.String(http.StatusOK, "valid")
	})

	// Send invalid payload
	bodyBytes, _ := json.Marshal(map[string]any{"name": "a"})
	req := httptest.NewRequest(http.MethodPost, "/test-validate", bytes.NewReader(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	server.Echo.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for validation failure, got %d (body: %s)", rec.Code, rec.Body.String())
	}

	var errResp platformHTTP.ErrorResponse
	_ = json.Unmarshal(rec.Body.Bytes(), &errResp)
	if errResp.Error.Code != "VALIDATION_FAILED" {
		t.Errorf("expected code VALIDATION_FAILED, got %s", errResp.Error.Code)
	}
	fields, ok := errResp.Error.Details["fields"].(map[string]any)
	if !ok || fields["name"] == nil {
		t.Errorf("expected validation fields for name, got: %+v", errResp.Error.Details)
	}
}

func TestHTTP_AppsAndCursorPagination(t *testing.T) {
	server, db, wspUUID, _ := setupTestServer(t)
	defer db.Close()

	var createdAppUUIDs []uuid.UUID
	defer func() {
		for _, aid := range createdAppUUIDs {
			_, _ = db.ExecContext(context.Background(), "DELETE FROM apps WHERE id = ?", aid)
		}
	}()

	mockProvisioner := apps.RepositoryProvisionerFunc(func(ctx context.Context, appID uuid.UUID, appName string) error {
		return nil
	})
	appsSvc := apps.NewService(db, mockProvisioner)
	v1 := server.V1Group()
	apps.NewHandler(appsSvc).RegisterRoutes(v1)

	// Seed 5 apps
	ctx := context.Background()
	adminActor := identity.Actor{
		ID:          "usr_dev",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: id.Format(id.PrefixWorkspace, wspUUID),
	}

	var createdIDs []string
	for i := 1; i <= 5; i++ {
		app, _, err := appsSvc.Create(ctx, adminActor, apps.CreateAppCommand{
			Name: "App " + string(rune('A'+i-1)),
			Slug: "app-" + strings.ToLower(string(rune('A'+i-1))) + "-" + wspUUID.String()[:6],
		})
		if err != nil {
			t.Fatalf("failed to create app: %v", err)
		}
		createdAppUUIDs = append(createdAppUUIDs, app.ID)
		createdIDs = append(createdIDs, id.Format(id.PrefixApp, app.ID))
	}

	// 1. Query limit=2
	req := httptest.NewRequest(http.MethodGet, "/v1/apps?limit=2", nil)
	req.Header.Set("Authorization", "Bearer dev-admin-token")
	rec := httptest.NewRecorder()
	server.Echo.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d: %s", rec.Code, rec.Body.String())
	}

	var page1 platformHTTP.ListEnvelope[apps.AppResponse]
	if err := json.Unmarshal(rec.Body.Bytes(), &page1); err != nil {
		t.Fatalf("failed to decode page1: %v", err)
	}

	if len(page1.Data) != 2 {
		t.Fatalf("expected 2 items, got %d", len(page1.Data))
	}
	if !page1.HasMore {
		t.Fatalf("expected has_more to be true")
	}
	if page1.Object != "list" {
		t.Errorf("expected object 'list', got %q", page1.Object)
	}

	// 2. Query page 2 starting_after second item
	secondID := page1.Data[1].ID
	req2 := httptest.NewRequest(http.MethodGet, "/v1/apps?limit=2&starting_after="+secondID, nil)
	req2.Header.Set("Authorization", "Bearer dev-admin-token")
	rec2 := httptest.NewRecorder()
	server.Echo.ServeHTTP(rec2, req2)

	var page2 platformHTTP.ListEnvelope[apps.AppResponse]
	_ = json.Unmarshal(rec2.Body.Bytes(), &page2)

	if len(page2.Data) != 2 {
		t.Fatalf("expected 2 items on page 2, got %d", len(page2.Data))
	}
	if page2.Data[0].ID == page1.Data[1].ID {
		t.Errorf("cursor did not advance")
	}
}

func TestHTTP_IdempotentDeploy(t *testing.T) {
	server, db, wspUUID, _ := setupTestServer(t)
	defer db.Close()

	var createdAppID uuid.UUID
	defer func() {
		if createdAppID != uuid.Nil {
			_, _ = db.ExecContext(context.Background(), "DELETE FROM apps WHERE id = ?", createdAppID)
		}
	}()

	ctx := context.Background()
	adminActor := identity.Actor{
		ID:          "usr_dev",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: id.Format(id.PrefixWorkspace, wspUUID),
	}

	mockProvisioner := apps.RepositoryProvisionerFunc(func(ctx context.Context, appID uuid.UUID, appName string) error {
		return nil
	})
	appsSvc := apps.NewService(db, mockProvisioner)
	app, env, err := appsSvc.Create(ctx, adminActor, apps.CreateAppCommand{
		Name: "DeployApp",
		Slug: "deploy-app-" + wspUUID.String()[:6],
	})
	if err != nil {
		t.Fatalf("create app: %v", err)
	}
	createdAppID = app.ID

	// Insert mock ready artifact
	artID := uuid.New()
	rawManifest := map[string]any{
		"manifest_version": 1,
		"runtime":         "cloudflare-worker",
		"entrypoint":      "worker/index.js",
	}
	art := &artifacts.Artifact{
		ID:              artID,
		WorkspaceID:     wspUUID,
		AppID:           app.ID,
		SHA256:          "dummy_sha256",
		ByteSize:        123,
		ManifestVersion: 1,
		Manifest:        rawManifest,
		Status:          artifacts.StatusReady,
		StoragePath:     "/dummy/path",
	}
	_, err = db.NewInsert().Model(art).Exec(ctx)
	if err != nil {
		t.Fatalf("insert artifact: %v", err)
	}

	clk := clock.New()
	storage, _ := artifacts.NewLocalStorage(t.TempDir())
	artSvc := artifacts.NewService(db, storage, clk)
	opsStore := operations.NewStore(db)
	depSvc := deployments.NewService(db, artSvc, opsStore, clk)

	v1 := server.V1Group()
	deployments.NewHandler(depSvc).RegisterRoutes(v1)

	envPrefixed := id.Format(id.PrefixEnvironment, env.ID)
	artPrefixed := id.Format(id.PrefixArtifact, art.ID)
	deployPayload, _ := json.Marshal(map[string]any{
		"artifact_id": artPrefixed,
	})

	key := "k-deploy-" + uuid.New().String()[:8]

	// First request with Idempotency-Key
	req := httptest.NewRequest(http.MethodPost, "/v1/environments/"+envPrefixed+"/deploy", bytes.NewReader(deployPayload))
	req.Header.Set("Authorization", "Bearer dev-admin-token")
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", key)
	rec := httptest.NewRecorder()
	server.Echo.ServeHTTP(rec, req)

	if rec.Code != http.StatusAccepted {
		t.Fatalf("expected 202 Accepted on first deploy, got %d: %s", rec.Code, rec.Body.String())
	}

	var res1 deployments.DeployResult
	if err := json.Unmarshal(rec.Body.Bytes(), &res1); err != nil {
		t.Fatalf("failed to decode res1: %v", err)
	}
	if !strings.HasPrefix(res1.Operation.ID, "op_") || !strings.HasPrefix(res1.Deployment.ID, "dep_") {
		t.Fatalf("unexpected res1 IDs: %+v", res1)
	}

	// Second request with SAME Idempotency-Key
	req2 := httptest.NewRequest(http.MethodPost, "/v1/environments/"+envPrefixed+"/deploy", bytes.NewReader(deployPayload))
	req2.Header.Set("Authorization", "Bearer dev-admin-token")
	req2.Header.Set("Content-Type", "application/json")
	req2.Header.Set("Idempotency-Key", key)
	rec2 := httptest.NewRecorder()
	server.Echo.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusAccepted {
		t.Fatalf("expected 202 Accepted on idempotent replay, got %d: %s", rec2.Code, rec2.Body.String())
	}

	var res2 deployments.DeployResult
	_ = json.Unmarshal(rec2.Body.Bytes(), &res2)

	if res2.Operation.ID != res1.Operation.ID || res2.Deployment.ID != res1.Deployment.ID {
		t.Fatalf("expected identical operation and deployment on replay, got %+v vs %+v", res1, res2)
	}
}
