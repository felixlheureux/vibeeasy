package artifacts

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

func createTestArchive(t *testing.T, manifest ManifestV1, files map[string]string) []byte {
	t.Helper()

	var buf bytes.Buffer
	gw := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gw)

	// Add manifest.json
	manifestJSON, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("failed to marshal test manifest: %v", err)
	}

	addFileToTar(t, tw, "manifest.json", manifestJSON)

	// Add additional files
	for path, content := range files {
		addFileToTar(t, tw, path, []byte(content))
	}

	if err := tw.Close(); err != nil {
		t.Fatalf("failed to close tar writer: %v", err)
	}
	if err := gw.Close(); err != nil {
		t.Fatalf("failed to close gzip writer: %v", err)
	}

	return buf.Bytes()
}

func addFileToTar(t *testing.T, tw *tar.Writer, name string, content []byte) {
	t.Helper()
	header := &tar.Header{
		Name:     name,
		Mode:     0644,
		Size:     int64(len(content)),
		Typeflag: tar.TypeReg,
	}
	if err := tw.WriteHeader(header); err != nil {
		t.Fatalf("failed to write tar header for %s: %v", name, err)
	}
	if _, err := tw.Write(content); err != nil {
		t.Fatalf("failed to write tar content for %s: %v", name, err)
	}
}

func computeHash(content string) string {
	h := sha256.New()
	h.Write([]byte(content))
	return hex.EncodeToString(h.Sum(nil))
}

func TestArtifactService_UploadAndDeduplication(t *testing.T) {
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

	// 1. Setup test workspace and app
	wspID := uuid.New()
	appID := uuid.New()
	_, err = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Test Wsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	if err != nil {
		t.Fatalf("insert workspace: %v", err)
	}
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, err = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'Test App', ?)", appID, wspID, "app-"+appID.String()[:8])
	if err != nil {
		t.Fatalf("insert app: %v", err)
	}

	// 2. Setup storage and service
	tempDir, err := os.MkdirTemp("", "artifacts-test-*")
	if err != nil {
		t.Fatalf("create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	storage, err := NewLocalStorage(tempDir)
	if err != nil {
		t.Fatalf("init local storage: %v", err)
	}

	mockClock := clock.NewMock(time.Date(2026, 9, 16, 21, 0, 0, 0, time.UTC))
	svc := NewService(db, storage, mockClock)

	actor := identity.Actor{
		ID:          "usr_owner",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: id.Format(id.PrefixWorkspace, wspID),
		Role:        "admin",
	}

	// 3. Build valid archive
	migrationSQL := "CREATE TABLE users (id INT PRIMARY KEY);"
	migHash := computeHash(migrationSQL)

	manifest := ManifestV1{
		ManifestVersion: 1,
		Runtime:         "cloudflare-worker",
		Entrypoint:      "worker/index.js",
		Bindings: []BindingConfig{
			{Name: "DB", Type: "d1", LogicalResource: "primary_database"},
		},
		Migrations: []MigrationConfig{
			{ID: "0001_init", Path: "migrations/0001_init.sql", SHA256: migHash},
		},
	}

	archiveBytes := createTestArchive(t, manifest, map[string]string{
		"worker/index.js":          "export default { fetch() { return new Response('OK'); } };",
		"migrations/0001_init.sql": migrationSQL,
	})

	// 4. Upload valid archive
	art1, err := svc.Upload(ctx, actor, appID, bytes.NewReader(archiveBytes))
	if err != nil {
		t.Fatalf("upload valid artifact failed: %v", err)
	}

	if art1.Status != StatusReady {
		t.Fatalf("expected status 'ready', got %s", art1.Status)
	}
	if art1.SHA256 == "" {
		t.Fatal("expected non-empty sha256")
	}

	// Verify file exists on disk
	if _, err := os.Stat(art1.StoragePath); err != nil {
		t.Fatalf("expected artifact file on disk at %s: %v", art1.StoragePath, err)
	}

	// 5. Test Deduplication: Upload exact same archive again for same app
	art2, err := svc.Upload(ctx, actor, appID, bytes.NewReader(archiveBytes))
	if err != nil {
		t.Fatalf("deduplicated upload failed: %v", err)
	}

	if art2.ID != art1.ID {
		t.Fatalf("expected deduplication to return same artifact ID %s, got %s", art1.ID, art2.ID)
	}

	// 6. Test Multi-App Scoping: Second app in same workspace uploads exact same archive
	appID2 := uuid.New()
	_, err = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'Test App 2', ?)", appID2, wspID, "app-"+appID2.String()[:8])
	if err != nil {
		t.Fatalf("insert second app: %v", err)
	}

	art3, err := svc.Upload(ctx, actor, appID2, bytes.NewReader(archiveBytes))
	if err != nil {
		t.Fatalf("second app upload identical archive failed: %v", err)
	}

	if art3.ID == art1.ID {
		t.Fatalf("expected second app to get distinct artifact ID, got %s", art3.ID)
	}
	if art3.AppID != appID2 {
		t.Fatalf("expected artifact AppID %s, got %s", appID2, art3.AppID)
	}
	if art3.StoragePath != art1.StoragePath {
		t.Fatalf("expected physical storage reuse at %s, got %s", art1.StoragePath, art3.StoragePath)
	}
}

func TestArtifactService_ValidationErrors(t *testing.T) {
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
	_, _ = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Test Wsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, _ = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'Test App', ?)", appID, wspID, "app-"+appID.String()[:8])

	tempDir, _ := os.MkdirTemp("", "artifacts-test-*")
	defer os.RemoveAll(tempDir)

	storage, _ := NewLocalStorage(tempDir)
	svc := NewService(db, storage, clock.New())

	actor := identity.Actor{
		ID:          "usr_owner",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: id.Format(id.PrefixWorkspace, wspID),
		Role:        "admin",
	}

	t.Run("missing entrypoint file in archive", func(t *testing.T) {
		manifest := ManifestV1{
			ManifestVersion: 1,
			Runtime:         "cloudflare-worker",
			Entrypoint:      "worker/missing.js",
		}
		archiveBytes := createTestArchive(t, manifest, nil)

		_, err := svc.Upload(ctx, actor, appID, bytes.NewReader(archiveBytes))
		if err == nil {
			t.Fatal("expected error for missing entrypoint, got nil")
		}

		var appErr *apperror.Error
		if !errors.As(err, &appErr) || appErr.Code != apperror.CodeArtifactInvalid {
			t.Fatalf("expected CodeArtifactInvalid, got %v", err)
		}
	})

	t.Run("migration checksum mismatch", func(t *testing.T) {
		manifest := ManifestV1{
			ManifestVersion: 1,
			Runtime:         "cloudflare-worker",
			Entrypoint:      "worker/index.js",
			Migrations: []MigrationConfig{
				{ID: "0001_init", Path: "migrations/0001_init.sql", SHA256: "0000000000000000000000000000000000000000000000000000000000000000"},
			},
		}
		archiveBytes := createTestArchive(t, manifest, map[string]string{
			"worker/index.js":          "export default {};",
			"migrations/0001_init.sql": "SELECT 1;",
		})

		_, err := svc.Upload(ctx, actor, appID, bytes.NewReader(archiveBytes))
		if err == nil {
			t.Fatal("expected error for checksum mismatch, got nil")
		}

		var appErr *apperror.Error
		if !errors.As(err, &appErr) || appErr.Code != apperror.CodeArtifactInvalid {
			t.Fatalf("expected CodeArtifactInvalid, got %v", err)
		}
	})

	t.Run("concrete provider UUID in logical binding rejected", func(t *testing.T) {
		manifest := ManifestV1{
			ManifestVersion: 1,
			Runtime:         "cloudflare-worker",
			Entrypoint:      "worker/index.js",
			Bindings: []BindingConfig{
				{Name: "DB", Type: "d1", LogicalResource: "12345678-1234-1234-1234-123456789abc"},
			},
		}
		archiveBytes := createTestArchive(t, manifest, map[string]string{
			"worker/index.js": "export default {};",
		})

		_, err := svc.Upload(ctx, actor, appID, bytes.NewReader(archiveBytes))
		if err == nil {
			t.Fatal("expected error for provider UUID in binding, got nil")
		}

		var appErr *apperror.Error
		if !errors.As(err, &appErr) || appErr.Code != apperror.CodeArtifactInvalid {
			t.Fatalf("expected CodeArtifactInvalid, got %v", err)
		}
	})

	t.Run("foreign workspace tenant isolation", func(t *testing.T) {
		manifest := ManifestV1{
			ManifestVersion: 1,
			Runtime:         "cloudflare-worker",
			Entrypoint:      "worker/index.js",
		}
		archiveBytes := createTestArchive(t, manifest, map[string]string{
			"worker/index.js": "export default {};",
		})

		foreignActor := identity.Actor{
			ID:          "usr_attacker",
			Type:        identity.ActorTypeHuman,
			WorkspaceID: id.Format(id.PrefixWorkspace, uuid.New()),
		}

		_, err := svc.Upload(ctx, foreignActor, appID, bytes.NewReader(archiveBytes))
		if err == nil {
			t.Fatal("expected error for unauthorized actor, got nil")
		}

		var appErr *apperror.Error
		if !errors.As(err, &appErr) || appErr.Code != apperror.CodeAppNotFound {
			t.Fatalf("expected CodeAppNotFound, got %v", err)
		}
	})
}
