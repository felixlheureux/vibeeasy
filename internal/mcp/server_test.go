package mcp_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/deployments"
	mcpPlatform "github.com/vibeeasy/platform/internal/mcp"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
	"github.com/vibeeasy/platform/internal/repositories"
	"github.com/vibeeasy/platform/internal/sandbox"
)

func setupTestMCP(t *testing.T) (*mcp.ClientSession, *bun.DB, uuid.UUID, func()) {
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

	// Use a dedicated, isolated test workspace to avoid mutating the developer's local workspace
	testWspUUID := uuid.New()
	testWspID := id.Format(id.PrefixWorkspace, testWspUUID)
	testActor := identity.Actor{
		ID:          identity.DevAgentID,
		Type:        identity.ActorTypeAgent,
		WorkspaceID: testWspID,
		Email:       "test-agent@vibeeasy.local",
		Role:        "admin",
	}

	_, err = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'MCPWsp', ?)", testWspUUID, "wsp-"+testWspUUID.String()[:8])
	if err != nil {
		t.Fatalf("insert workspace: %v", err)
	}

	clk := clock.New()
	storage, _ := artifacts.NewLocalStorage(t.TempDir())
	cfClient := cloudflare.NewFakeClient()
	gitProvider := repositories.NewFakeProvider()

	repoSvc := repositories.NewService(db, gitProvider)
	appsSvc := apps.NewService(db, repoSvc.AsProvisioner())
	sbRuntime := sandbox.NewFakeRuntime()
	sbSvc := sandbox.NewService(sbRuntime, appsSvc, repoSvc)
	artSvc := artifacts.NewService(db, storage, clk)
	opsStore := operations.NewStore(db)
	opsSvc := operations.NewService(db, opsStore)
	depSvc := deployments.NewService(db, artSvc, opsStore, clk)

	srv := mcpPlatform.NewServer(mcpPlatform.Config{
		DB:           db,
		Apps:         appsSvc,
		Repositories: repoSvc,
		Sandbox:      sbSvc,
		Artifacts:    artSvc,
		Deployments:  depSvc,
		Operations:   opsSvc,
		Cloudflare:   cfClient,
		Actor:        &testActor,
	})

	clientTransport, serverTransport := mcp.NewInMemoryTransports()

	serverCtx, serverCancel := context.WithCancel(context.Background())
	go func() {
		_ = srv.Run(serverCtx, serverTransport)
	}()

	client := mcp.NewClient(&mcp.Implementation{Name: "test-client", Version: "0.1.0"}, nil)
	session, err := client.Connect(ctx, clientTransport, nil)
	if err != nil {
		serverCancel()
		t.Fatalf("client connect: %v", err)
	}

	cleanup := func() {
		_ = session.Close()
		serverCancel()
		_, _ = db.ExecContext(context.Background(), "DELETE FROM workspaces WHERE id = ?", testWspUUID)
		db.Close()
	}

	return session, db, testWspUUID, cleanup
}

func TestMCP_ListTools(t *testing.T) {
	session, _, _, cleanup := setupTestMCP(t)
	defer cleanup()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	list, err := session.ListTools(ctx, nil)
	if err != nil {
		t.Fatalf("ListTools failed: %v", err)
	}

	expectedTools := map[string]bool{
		"apps.create":          false,
		"apps.inspect":         false,
		"apps.health":          false,
		"workspace.list":       false,
		"workspace.read":       false,
		"workspace.write":      false,
		"workspace.search":     false,
		"workspace.exec":       false,
		"workspace.processes":  false,
		"workspace.logs":       false,
		"workspace.preview":    false,
		"workspace.checkpoint": false,
		"production.deploy":    false,
		"production.status":    false,
		"operations.get":       false,
		"logs.search":          false,
	}

	for _, tool := range list.Tools {
		if tool.Name == "sandbox.reset" {
			t.Errorf("dangerous sandbox.reset tool should not be registered in MCP server")
		}
		if _, ok := expectedTools[tool.Name]; ok {
			expectedTools[tool.Name] = true
		}
	}

	for name, found := range expectedTools {
		if !found {
			t.Errorf("expected tool %q was not found in ListTools response", name)
		}
	}
}

func TestMCP_AppsCreateAndInspect(t *testing.T) {
	session, _, _, cleanup := setupTestMCP(t)
	defer cleanup()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// 1. Call apps.create
	res, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "apps.create",
		Arguments: map[string]any{
			"name":            "MCP Test App",
			"slug":            "mcp-test-app",
			"idempotency_key": "k-app-1",
		},
	})
	if err != nil {
		t.Fatalf("CallTool apps.create: %v", err)
	}
	if res.IsError {
		t.Fatalf("apps.create returned error: %s", res.Content[0].(*mcp.TextContent).Text)
	}

	text := res.Content[0].(*mcp.TextContent).Text
	var createResult struct {
		App         apps.AppResponse         `json:"app"`
		Environment apps.EnvironmentResponse `json:"environment"`
	}
	if err := json.Unmarshal([]byte(text), &createResult); err != nil {
		t.Fatalf("unmarshal create result: %v (raw: %s)", err, text)
	}

	if !strings.HasPrefix(createResult.App.ID, "app_") {
		t.Errorf("expected app_... ID, got %s", createResult.App.ID)
	}
	if !strings.HasPrefix(createResult.Environment.ID, "env_") {
		t.Errorf("expected env_... ID, got %s", createResult.Environment.ID)
	}

	// 2. Call apps.inspect
	inspectRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "apps.inspect",
		Arguments: map[string]any{
			"app_id": createResult.App.ID,
		},
	})
	if err != nil {
		t.Fatalf("CallTool apps.inspect: %v", err)
	}
	if inspectRes.IsError {
		t.Fatalf("apps.inspect returned error: %+v", inspectRes.Content)
	}

	inspectText := inspectRes.Content[0].(*mcp.TextContent).Text
	if !strings.Contains(inspectText, createResult.App.ID) {
		t.Errorf("inspect text does not contain app ID: %s", inspectText)
	}
}

func TestMCP_IdempotentDeploy(t *testing.T) {
	session, db, wspUUID, cleanup := setupTestMCP(t)
	defer cleanup()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// 1a. Missing idempotency key rejected by MCP schema validation
	badRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "production.deploy",
		Arguments: map[string]any{
			"app_id": "app_01m2pftmmae99bm74dfjcyhv4a",
		},
	})
	if err != nil {
		t.Fatalf("CallTool production.deploy: %v", err)
	}
	if !badRes.IsError {
		t.Fatal("expected IsError=true when idempotency_key is omitted")
	}

	// 1b. Blank idempotency key rejected with VALIDATION_FAILED application error
	blankRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "production.deploy",
		Arguments: map[string]any{
			"app_id":          "app_01m2pftmmae99bm74dfjcyhv4a",
			"idempotency_key": "   ",
		},
	})
	if err != nil {
		t.Fatalf("CallTool production.deploy with blank key: %v", err)
	}
	if !blankRes.IsError {
		t.Fatal("expected IsError=true when idempotency_key is blank")
	}
	var errPayload mcpPlatform.ToolErrorResponse
	text := blankRes.Content[0].(*mcp.TextContent).Text
	_ = json.Unmarshal([]byte(text), &errPayload)
	if errPayload.Error.Code != "VALIDATION_FAILED" {
		t.Errorf("expected code VALIDATION_FAILED, got %s (body: %s)", errPayload.Error.Code, text)
	}

	// 2. Setup app and environment in DB
	appUUID := uuid.New()
	envUUID := uuid.New()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'MCPDeployApp', ?)", appUUID, wspUUID, "mcp-deploy-"+appUUID.String()[:6])
	_, _ = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name, is_busy) VALUES (?, ?, 'sandbox', false)", envUUID, appUUID)

	art := &artifacts.Artifact{
		ID:              uuid.New(),
		WorkspaceID:     wspUUID,
		AppID:           appUUID,
		SHA256:          "dummy_hash",
		ByteSize:        100,
		ManifestVersion: 1,
		Manifest:        map[string]any{"entrypoint": "index.js"},
		Status:          artifacts.StatusReady,
		StoragePath:     "/dummy",
	}
	_, _ = db.NewInsert().Model(art).Exec(ctx)

	appPrefixed := id.Format(id.PrefixApp, appUUID)

	// First deploy call
	deployRes1, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "production.deploy",
		Arguments: map[string]any{
			"app_id":          appPrefixed,
			"idempotency_key": "k-mcp-deploy-1",
		},
	})
	if err != nil {
		t.Fatalf("CallTool production.deploy: %v", err)
	}
	if deployRes1.IsError {
		t.Fatalf("deploy returned error: %s", deployRes1.Content[0].(*mcp.TextContent).Text)
	}

	var result1 struct {
		Operation  operations.OperationResponse `json:"operation"`
		CommitSHA  string                       `json:"commit_sha"`
	}
	_ = json.Unmarshal([]byte(deployRes1.Content[0].(*mcp.TextContent).Text), &result1)
	if !strings.HasPrefix(result1.Operation.ID, "op_") {
		t.Errorf("expected op_... ID, got %s", result1.Operation.ID)
	}

	// Replay deploy call with SAME idempotency key
	deployRes2, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "production.deploy",
		Arguments: map[string]any{
			"app_id":          appPrefixed,
			"idempotency_key": "k-mcp-deploy-1",
		},
	})
	if err != nil {
		t.Fatalf("CallTool replay production.deploy: %v", err)
	}
	if deployRes2.IsError {
		t.Fatalf("deploy replay returned error: %s", deployRes2.Content[0].(*mcp.TextContent).Text)
	}

	var result2 struct {
		Operation  operations.OperationResponse `json:"operation"`
		CommitSHA  string                       `json:"commit_sha"`
	}
	_ = json.Unmarshal([]byte(deployRes2.Content[0].(*mcp.TextContent).Text), &result2)

	if result1.Operation.ID != result2.Operation.ID {
		t.Fatalf("expected identical op ID on replay: %s vs %s", result1.Operation.ID, result2.Operation.ID)
	}
}

func TestMCP_OperationsGetMissing(t *testing.T) {
	session, _, _, cleanup := setupTestMCP(t)
	defer cleanup()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	missingOpID := id.Format(id.PrefixOperation, uuid.New())
	res, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "operations.get",
		Arguments: map[string]any{
			"operation_id": missingOpID,
		},
	})
	if err != nil {
		t.Fatalf("CallTool operations.get: %v", err)
	}
	if !res.IsError {
		t.Fatal("expected IsError=true for missing operation")
	}

	var errPayload mcpPlatform.ToolErrorResponse
	_ = json.Unmarshal([]byte(res.Content[0].(*mcp.TextContent).Text), &errPayload)
	if errPayload.Error.Code != "OPERATION_NOT_FOUND" {
		t.Errorf("expected code OPERATION_NOT_FOUND, got %s", errPayload.Error.Code)
	}
}
