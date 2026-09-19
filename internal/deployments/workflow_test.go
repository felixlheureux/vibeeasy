package deployments

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

type redirectTransport struct {
	targetHost   string
	targetScheme string
	base         http.RoundTripper
}

func (t *redirectTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	cloned := req.Clone(req.Context())
	cloned.URL.Scheme = t.targetScheme
	cloned.URL.Host = t.targetHost
	base := t.base
	if base == nil {
		base = http.DefaultTransport
	}
	return base.RoundTrip(cloned)
}

func mockServerClient(server *httptest.Server) *http.Client {
	u, _ := url.Parse(server.URL)
	return &http.Client{
		Transport: &redirectTransport{
			targetHost:   u.Host,
			targetScheme: u.Scheme,
			base:         server.Client().Transport,
		},
	}
}

func createTestArtifactArchive(t *testing.T, targetPath string, migrationSQL string) (string, int64) {
	t.Helper()

	h := sha256.New()
	h.Write([]byte(migrationSQL))
	migHash := hex.EncodeToString(h.Sum(nil))

	manifest := artifacts.ManifestV1{
		ManifestVersion: 1,
		Runtime:         "cloudflare-worker",
		Entrypoint:      "worker/index.js",
		Bindings: []artifacts.BindingConfig{
			{Name: "DB", Type: "d1", LogicalResource: "primary_database"},
		},
		Migrations: []artifacts.MigrationConfig{
			{ID: "0001_init", Path: "migrations/0001_init.sql", SHA256: migHash},
		},
	}

	manifestBytes, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("marshal manifest: %v", err)
	}

	outFile, err := os.Create(targetPath)
	if err != nil {
		t.Fatalf("create archive file: %v", err)
	}
	defer outFile.Close()

	hasher := sha256.New()
	multiWriter := io.MultiWriter(outFile, hasher)

	gw := gzip.NewWriter(multiWriter)
	tw := tar.NewWriter(gw)

	writeFile := func(name string, content []byte) {
		hdr := &tar.Header{
			Name:     name,
			Mode:     0644,
			Size:     int64(len(content)),
			Typeflag: tar.TypeReg,
		}
		if err := tw.WriteHeader(hdr); err != nil {
			t.Fatalf("write tar header: %v", err)
		}
		if _, err := tw.Write(content); err != nil {
			t.Fatalf("write tar content: %v", err)
		}
	}

	writeFile("manifest.json", manifestBytes)
	writeFile("worker/index.js", []byte("export default { fetch() { return new Response('OK'); } };"))
	writeFile("migrations/0001_init.sql", []byte(migrationSQL))

	if err := tw.Close(); err != nil {
		t.Fatalf("close tar: %v", err)
	}
	if err := gw.Close(); err != nil {
		t.Fatalf("close gzip: %v", err)
	}

	fi, _ := outFile.Stat()
	return hex.EncodeToString(hasher.Sum(nil)), fi.Size()
}

func TestWorkflow_HappyPath(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()

	// 1. Setup mock probe HTTP server that responds 200 OK
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("OK"))
	}))
	defer server.Close()

	// 2. Setup test entity hierarchy
	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	artID := uuid.New()
	depID := uuid.New()
	opID := uuid.New()

	_, _ = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Wsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'App', ?)", appID, wspID, "app-"+appID.String()[:8])
	_, _ = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name, is_busy, active_operation_id) VALUES (?, ?, 'sandbox', true, ?)", envID, appID, opID)

	// Build artifact on disk
	tempDir, _ := os.MkdirTemp("", "deploy-wf-*")
	defer os.RemoveAll(tempDir)

	archivePath := tempDir + "/test.tar.gz"
	migSQL := "CREATE TABLE items (id INT PRIMARY KEY);"
	artHash, size := createTestArtifactArchive(t, archivePath, migSQL)

	rawManifest := map[string]any{
		"manifest_version": 1,
		"runtime":         "cloudflare-worker",
		"entrypoint":      "worker/index.js",
		"bindings": []any{
			map[string]any{"name": "DB", "type": "d1", "logical_resource": "primary_database"},
		},
		"migrations": []any{
			map[string]any{
				"id":     "0001_init",
				"path":   "migrations/0001_init.sql",
				"sha256": "dummy",
			},
		},
	}
	art := &artifacts.Artifact{
		ID:              artID,
		WorkspaceID:     wspID,
		AppID:           appID,
		SHA256:          artHash,
		ByteSize:        size,
		ManifestVersion: 1,
		Manifest:        rawManifest,
		Status:          artifacts.StatusReady,
		StoragePath:     archivePath,
		CreatedAt:       time.Now().UTC(),
	}
	_, err = db.NewInsert().Model(art).Exec(ctx)
	if err != nil {
		t.Fatalf("insert artifact: %v", err)
	}

	_, err = db.ExecContext(ctx, `
		INSERT INTO deployments (id, workspace_id, app_id, environment_id, artifact_id, status)
		VALUES (?, ?, ?, ?, ?, 'pending');
	`, depID, wspID, appID, envID, artID)
	if err != nil {
		t.Fatalf("insert deployment: %v", err)
	}

	_, err = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, requested_by, lease_owner, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'running', 'tester', 'worker-1', 1);
	`, opID, wspID, appID, envID)
	if err != nil {
		t.Fatalf("insert operation: %v", err)
	}

	// 3. Assemble workflow engine with fake Cloudflare and mock HTTP probe
	opsStore := operations.NewStore(db)
	cfFake := cloudflare.NewFakeClient()
	storage, _ := artifacts.NewLocalStorage(tempDir)

	// Mock HTTP client redirecting health probe to test server
	mockClient := mockServerClient(server)

	engine := NewWorkflowEngine(db, opsStore, cfFake, storage, mockClient)

	// 4. Execute workflow
	ec := ExecutionContext{
		OperationID:     opID,
		DeploymentID:    depID,
		LeaseOwner:      "worker-1",
		LeaseGeneration: 1,
	}

	err = engine.Execute(ctx, ec)
	if err != nil {
		t.Fatalf("workflow execution failed: %v", err)
	}

	// 5. Verify deployment is active and environment unlocked
	dep := new(Deployment)
	_ = db.NewSelect().Model(dep).Where("id = ?", depID).Scan(ctx)
	if dep.Status != StatusActive {
		t.Fatalf("expected deployment status %s, got %s", StatusActive, dep.Status)
	}
	if dep.DeployedAt == nil {
		t.Fatal("expected non-nil deployed_at")
	}

	op := new(operations.Operation)
	_ = db.NewSelect().Model(op).Where("id = ?", opID).Scan(ctx)
	if op.Status != operations.StatusSucceeded {
		t.Fatalf("expected operation status %s, got %s", operations.StatusSucceeded, op.Status)
	}

	// Verify environment mutex unlocked
	var isBusy bool
	_ = db.NewSelect().Table("environments").Column("is_busy").Where("id = ?", envID).Scan(ctx, &isBusy)
	if isBusy {
		t.Fatal("expected environment is_busy to be false after completion")
	}

	// Verify all 7 steps recorded
	steps, err := opsStore.GetStepRecords(ctx, opID)
	if err != nil {
		t.Fatalf("get step records: %v", err)
	}
	if len(steps) != 7 {
		t.Fatalf("expected 7 checkpointed steps, got %d", len(steps))
	}
}

func TestWorkflow_CrashResumption(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()

	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	artID := uuid.New()
	depID := uuid.New()
	opID := uuid.New()

	_, _ = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Wsp Res', ?)", wspID, "wsp-"+wspID.String()[:8])
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'App Res', ?)", appID, wspID, "app-"+appID.String()[:8])
	_, _ = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name, is_busy, active_operation_id) VALUES (?, ?, 'sandbox', true, ?)", envID, appID, opID)

	tempDir, _ := os.MkdirTemp("", "deploy-res-*")
	defer os.RemoveAll(tempDir)

	archivePath := tempDir + "/test_res.tar.gz"
	migSQL := "CREATE TABLE res_items (id INT PRIMARY KEY);"
	artHash, size := createTestArtifactArchive(t, archivePath, migSQL)

	rawManifest := map[string]any{
		"manifest_version": 1,
		"runtime":         "cloudflare-worker",
		"entrypoint":      "worker/index.js",
	}
	art := &artifacts.Artifact{
		ID:              artID,
		WorkspaceID:     wspID,
		AppID:           appID,
		SHA256:          artHash,
		ByteSize:        size,
		ManifestVersion: 1,
		Manifest:        rawManifest,
		Status:          artifacts.StatusReady,
		StoragePath:     archivePath,
		CreatedAt:       time.Now().UTC(),
	}
	_, _ = db.NewInsert().Model(art).Exec(ctx)

	_, _ = db.ExecContext(ctx, `
		INSERT INTO deployments (id, workspace_id, app_id, environment_id, artifact_id, status)
		VALUES (?, ?, ?, ?, ?, 'pending');
	`, depID, wspID, appID, envID, artID)

	// Simulate crash: Operation was running at Phase 3 (migrate), worker died,
	// Worker-2 takes over with generation 2
	_, _ = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, current_phase, requested_by, lease_owner, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'running', 'migrate', 'tester', 'worker-2', 2);
	`, opID, wspID, appID, envID)

	opsStore := operations.NewStore(db)

	// Seed existing steps 1, 2, 3 as succeeded under previous generation
	_ = opsStore.CheckpointStep(ctx, opID, operations.PhaseValidateArtifact, operations.StatusSucceeded, operations.PhaseValidateArtifact, operations.StatusRunning, "worker-2", 2, nil, nil, nil, nil)
	_ = opsStore.CheckpointStep(ctx, opID, operations.PhaseEnsureDatabase, operations.StatusSucceeded, operations.PhaseEnsureDatabase, operations.StatusRunning, "worker-2", 2, nil, map[string]any{"d1_database_id": "mock_db_123"}, nil, nil)
	_ = opsStore.CheckpointStep(ctx, opID, operations.PhaseMigrate, operations.StatusSucceeded, operations.PhaseMigrate, operations.StatusRunning, "worker-2", 2, nil, nil, nil, nil)

	cfFake := cloudflare.NewFakeClient()
	storage, _ := artifacts.NewLocalStorage(tempDir)
	engine := NewWorkflowEngine(db, opsStore, cfFake, storage, mockServerClient(server))

	// Run resumption execution
	err = engine.Execute(ctx, ExecutionContext{
		OperationID:     opID,
		DeploymentID:    depID,
		LeaseOwner:      "worker-2",
		LeaseGeneration: 2,
	})
	if err != nil {
		t.Fatalf("resumption execution failed: %v", err)
	}

	// Verify operation succeeded and deployment activated
	op := new(operations.Operation)
	_ = db.NewSelect().Model(op).Where("id = ?", opID).Scan(ctx)
	if op.Status != operations.StatusSucceeded {
		t.Fatalf("expected succeeded, got %s", op.Status)
	}
}

func TestWorkflow_FencedOutRejection(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()

	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	artID := uuid.New()
	depID := uuid.New()
	opID := uuid.New()

	_, _ = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Wsp Fence', ?)", wspID, "wsp-"+wspID.String()[:8])
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'App Fence', ?)", appID, wspID, "app-"+appID.String()[:8])
	_, _ = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name) VALUES (?, ?, 'sandbox')", envID, appID)

	tempDir, _ := os.MkdirTemp("", "deploy-fence-*")
	defer os.RemoveAll(tempDir)

	archivePath := tempDir + "/test_fence.tar.gz"
	artHash, size := createTestArtifactArchive(t, archivePath, "SELECT 1;")

	art := &artifacts.Artifact{
		ID:              artID,
		WorkspaceID:     wspID,
		AppID:           appID,
		SHA256:          artHash,
		ByteSize:        size,
		ManifestVersion: 1,
		Manifest:        map[string]any{"manifest_version": 1, "runtime": "cloudflare-worker", "entrypoint": "worker/index.js"},
		Status:          artifacts.StatusReady,
		StoragePath:     archivePath,
		CreatedAt:       time.Now().UTC(),
	}
	_, _ = db.NewInsert().Model(art).Exec(ctx)

	_, _ = db.ExecContext(ctx, `
		INSERT INTO deployments (id, workspace_id, app_id, environment_id, artifact_id, status)
		VALUES (?, ?, ?, ?, ?, 'pending');
	`, depID, wspID, appID, envID, artID)

	// Operation was bumped to generation 2 by another worker
	_, _ = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, requested_by, lease_owner, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'running', 'tester', 'worker-B', 2);
	`, opID, wspID, appID, envID)

	opsStore := operations.NewStore(db)
	cfFake := cloudflare.NewFakeClient()
	storage, _ := artifacts.NewLocalStorage(tempDir)
	engine := NewWorkflowEngine(db, opsStore, cfFake, storage, nil)

	// Worker-A tries to execute with old generation 1
	err = engine.Execute(ctx, ExecutionContext{
		OperationID:     opID,
		DeploymentID:    depID,
		LeaseOwner:      "worker-A",
		LeaseGeneration: 1,
	})

	if err == nil {
		t.Fatal("expected fenced out error, got nil")
	}
	if !errors.Is(err, operations.ErrFencedOut) {
		t.Fatalf("expected ErrFencedOut, got %v", err)
	}
}

func TestWorkflow_InvalidArtifactFailsPhase5WithoutDummyScript(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()
	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	depID := uuid.New()
	opID := uuid.New()
	artID := uuid.New()

	_, _ = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'TestWsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	defer func() {
		_, _ = db.ExecContext(context.Background(), "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'App', ?)", appID, wspID, "app-"+appID.String()[:8])
	_, _ = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name, is_busy, active_operation_id) VALUES (?, ?, 'sandbox', true, ?)", envID, appID, opID)

	tempDir, _ := os.MkdirTemp("", "deploy-invalid-art-*")
	defer os.RemoveAll(tempDir)

	// Create an archive that is completely missing worker/index.js
	archivePath := tempDir + "/test_missing_entrypoint.tar.gz"
	outFile, _ := os.Create(archivePath)
	hasher := sha256.New()
	mw := io.MultiWriter(outFile, hasher)
	gw := gzip.NewWriter(mw)
	tw := tar.NewWriter(gw)
	_ = tw.WriteHeader(&tar.Header{Name: "other.txt", Mode: 0644, Size: 4, Typeflag: tar.TypeReg})
	_, _ = tw.Write([]byte("test"))
	_ = tw.Close()
	_ = gw.Close()
	_ = outFile.Close()

	info, _ := os.Stat(archivePath)
	artHash := hex.EncodeToString(hasher.Sum(nil))
	size := info.Size()

	art := &artifacts.Artifact{
		ID:              artID,
		WorkspaceID:     wspID,
		AppID:           appID,
		SHA256:          artHash,
		ByteSize:        size,
		ManifestVersion: 1,
		Manifest:        map[string]any{"manifest_version": 1, "runtime": "cloudflare-worker", "entrypoint": "worker/index.js"},
		Status:          artifacts.StatusReady,
		StoragePath:     archivePath,
		CreatedAt:       time.Now().UTC(),
	}
	_, _ = db.NewInsert().Model(art).Exec(ctx)

	_, _ = db.ExecContext(ctx, `
		INSERT INTO deployments (id, workspace_id, app_id, environment_id, artifact_id, status)
		VALUES (?, ?, ?, ?, ?, 'pending');
	`, depID, wspID, appID, envID, artID)

	_, _ = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, requested_by, lease_owner, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'running', 'tester', 'worker-1', 1);
	`, opID, wspID, appID, envID)

	opsStore := operations.NewStore(db)
	cfFake := cloudflare.NewFakeClient()
	storage, _ := artifacts.NewLocalStorage(tempDir)
	engine := NewWorkflowEngine(db, opsStore, cfFake, storage, nil)

	err = engine.Execute(ctx, ExecutionContext{
		OperationID:     opID,
		DeploymentID:    depID,
		LeaseOwner:      "worker-1",
		LeaseGeneration: 1,
	})

	if err == nil {
		t.Fatal("expected execution error on missing entrypoint, got nil")
	}

	// Verify that NO worker script was deployed to Cloudflare
	scriptName := cloudflare.ScriptName(appID, "sandbox")
	if deployedReq, exists := cfFake.GetDeployment(scriptName); exists {
		t.Fatalf("expected no script deployed, but found deployed script: %s", string(deployedReq.ScriptContent))
	}
}

func TestWorkflow_StaleWorkerCannotUnlockEnvironmentOnFailure(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()
	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	depID := uuid.New()
	opID := uuid.New()

	_, _ = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'TestWsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	defer func() {
		_, _ = db.ExecContext(context.Background(), "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'App', ?)", appID, wspID, "app-"+appID.String()[:8])
	_, _ = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name, is_busy, active_operation_id) VALUES (?, ?, 'sandbox', true, ?)", envID, appID, opID)

	_, _ = db.ExecContext(ctx, `
		INSERT INTO deployments (id, workspace_id, app_id, environment_id, artifact_id, status)
		VALUES (?, ?, ?, ?, ?, 'pending');
	`, depID, wspID, appID, envID, uuid.New())

	// Operation was taken over by worker-B with lease_generation = 2
	_, _ = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, requested_by, lease_owner, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'running', 'tester', 'worker-B', 2);
	`, opID, wspID, appID, envID)

	opsStore := operations.NewStore(db)
	engine := NewWorkflowEngine(db, opsStore, cloudflare.NewFakeClient(), nil, nil)

	// Worker-A (stale, lease_generation = 1) encounters a failure and calls failOperation
	staleEC := ExecutionContext{
		OperationID:     opID,
		DeploymentID:    depID,
		LeaseOwner:      "worker-A",
		LeaseGeneration: 1,
	}

	_ = engine.failOperation(ctx, staleEC, operations.PhaseValidateArtifact, "ARTIFACT_NOT_FOUND", "stale worker failed")

	// Verify environment remains busy and locked
	var isBusy bool
	var activeOpID uuid.UUID
	err = db.NewSelect().
		Table("environments").
		Column("is_busy", "active_operation_id").
		Where("id = ?", envID).
		Scan(ctx, &isBusy, &activeOpID)
	if err != nil {
		t.Fatalf("query environment: %v", err)
	}

	if !isBusy {
		t.Fatal("security violation: stale worker cleared environment is_busy lock!")
	}
	if activeOpID != opID {
		t.Fatalf("expected active_operation_id %s, got %s", opID, activeOpID)
	}
}

func TestWorkflow_StaticAssetsUploadAndBinding(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()

	// 1. Setup workspace, app, env, and artifact
	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	artID := uuid.New()
	depID := uuid.New()
	opID := uuid.New()

	_, err = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Test Wsp Assets', ?)", wspID, "wsp-"+wspID.String()[:8])
	if err != nil {
		t.Fatalf("insert workspace: %v", err)
	}
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, err = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'Assets App', ?)", appID, wspID, "app-"+appID.String()[:8])
	if err != nil {
		t.Fatalf("insert app: %v", err)
	}

	_, err = db.ExecContext(ctx, `
		INSERT INTO environments (id, app_id, name, is_busy, active_operation_id)
		VALUES (?, ?, 'sandbox', true, ?)
	`, envID, appID, opID)
	if err != nil {
		t.Fatalf("insert environment: %v", err)
	}

	// Create archive with static assets
	tempArchive, err := os.CreateTemp("", "artifact-assets-*.tar.gz")
	if err != nil {
		t.Fatalf("create temp archive: %v", err)
	}
	archivePath := tempArchive.Name()
	tempArchive.Close()
	defer os.Remove(archivePath)

	manifest := artifacts.ManifestV1{
		ManifestVersion: 1,
		Runtime:         "cloudflare-worker",
		Entrypoint:      "worker/index.js",
		Assets: &artifacts.AssetsConfig{
			Directory: "dist/client",
		},
	}
	manifestBytes, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("marshal manifest: %v", err)
	}

	outFile, err := os.Create(archivePath)
	if err != nil {
		t.Fatalf("open archive for writing: %v", err)
	}
	gw := gzip.NewWriter(outFile)
	tw := tar.NewWriter(gw)

	writeFile := func(name string, content []byte) {
		hdr := &tar.Header{
			Name:     name,
			Mode:     0644,
			Size:     int64(len(content)),
			Typeflag: tar.TypeReg,
		}
		if err := tw.WriteHeader(hdr); err != nil {
			t.Fatalf("write tar header: %v", err)
		}
		if _, err := tw.Write(content); err != nil {
			t.Fatalf("write tar content: %v", err)
		}
	}

	indexHTML := []byte("<!DOCTYPE html><html><body><h1>Hello VibeEasy</h1></body></html>")
	styleCSS := []byte("body { background: #121212; color: #fff; }")

	writeFile("manifest.json", manifestBytes)
	writeFile("worker/index.js", []byte("export default { fetch() { return new Response('OK'); } };"))
	writeFile("dist/client/index.html", indexHTML)
	writeFile("dist/client/assets/style.css", styleCSS)

	tw.Close()
	gw.Close()
	outFile.Close()

	_, err = db.ExecContext(ctx, `
		INSERT INTO artifacts (id, workspace_id, app_id, sha256, byte_size, manifest_version, manifest, status, storage_path)
		VALUES (?, ?, ?, 'hashassets', 1234, 1, ?, 'ready', ?)
	`, artID, wspID, appID, string(manifestBytes), archivePath)
	if err != nil {
		t.Fatalf("insert artifact: %v", err)
	}

	scriptName := cloudflare.ScriptName(appID, "sandbox")
	_, err = db.ExecContext(ctx, `
		INSERT INTO deployments (id, workspace_id, app_id, environment_id, artifact_id, status)
		VALUES (?, ?, ?, ?, ?, 'pending')
	`, depID, wspID, appID, envID, artID)
	if err != nil {
		t.Fatalf("insert deployment: %v", err)
	}

	_, err = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, requested_by, lease_owner, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'running', 'tester', 'worker-1', 1)
	`, opID, wspID, appID, envID)
	if err != nil {
		t.Fatalf("insert operation: %v", err)
	}

	probeServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("OK"))
	}))
	defer probeServer.Close()

	opsStore := operations.NewStore(db)
	fakeCF := cloudflare.NewFakeClient()
	engine := NewWorkflowEngine(db, opsStore, fakeCF, nil, mockServerClient(probeServer))

	ec := ExecutionContext{
		OperationID:     opID,
		DeploymentID:    depID,
		LeaseOwner:      "worker-1",
		LeaseGeneration: 1,
	}

	err = engine.Execute(ctx, ec)
	if err != nil {
		t.Fatalf("workflow execution failed: %v", err)
	}

	// 1. Verify Phase 4 uploaded assets
	uploaded := fakeCF.GetUploadedAssets(scriptName)
	if len(uploaded) != 2 {
		t.Fatalf("expected 2 uploaded asset files, got %d", len(uploaded))
	}

	foundHTML := false
	foundCSS := false
	for _, a := range uploaded {
		if a.Path == "index.html" && bytes.Equal(a.Content, indexHTML) {
			foundHTML = true
		}
		if a.Path == "assets/style.css" && bytes.Equal(a.Content, styleCSS) {
			foundCSS = true
		}
	}
	if !foundHTML {
		t.Error("expected index.html to be uploaded with exact content")
	}
	if !foundCSS {
		t.Error("expected assets/style.css to be uploaded with exact content")
	}

	// 2. Verify Phase 5 deployed worker with AssetsJWT
	depReq, ok := fakeCF.GetDeployment(scriptName)
	if !ok {
		t.Fatalf("deployment request for %s not found in fake CF", scriptName)
	}
	if depReq.AssetsJWT == "" {
		t.Fatal("expected non-empty AssetsJWT bound to deployed worker")
	}

	// 3. Verify deployment marked active
	var depStatus string
	err = db.NewSelect().Table("deployments").Column("status").Where("id = ?", depID).Scan(ctx, &depStatus)
	if err != nil {
		t.Fatalf("query deployment status: %v", err)
	}
	if depStatus != "active" {
		t.Fatalf("expected deployment status 'active', got %s", depStatus)
	}
}
