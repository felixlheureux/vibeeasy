package testapp

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/artifacts"
)

// ArtifactBundle contains raw bytes and metadata for an in-memory test artifact archive.
type ArtifactBundle struct {
	ArchiveBytes []byte
	SHA256       string
	ByteSize     int64
	Manifest     artifacts.ManifestV1
}

// BuildTestArtifactArchive creates a valid in-memory .tar.gz bundle containing manifest.json, worker/index.js, and optional migration.
func BuildTestArtifactArchive(t *testing.T, migrationSQL string) ArtifactBundle {
	t.Helper()

	var buf bytes.Buffer
	hasher := sha256.New()
	gw := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gw)

	writeFile := func(name string, content []byte) {
		hdr := &tar.Header{
			Name:     name,
			Mode:     0644,
			Size:     int64(len(content)),
			Typeflag: tar.TypeReg,
		}
		if err := tw.WriteHeader(hdr); err != nil {
			t.Fatalf("write tar header for %s: %v", name, err)
		}
		if _, err := tw.Write(content); err != nil {
			t.Fatalf("write tar content for %s: %v", name, err)
		}
	}

	// 1. Worker script
	workerCode := []byte("export default { fetch(req, env) { return new Response('OK'); } };")
	writeFile("worker/index.js", workerCode)

	// 2. Optional migration
	var migrations []artifacts.MigrationConfig
	if migrationSQL != "" {
		migHash := sha256.Sum256([]byte(migrationSQL))
		migHashHex := hex.EncodeToString(migHash[:])
		writeFile("migrations/0001_init.sql", []byte(migrationSQL))
		migrations = append(migrations, artifacts.MigrationConfig{
			ID:     "0001_init",
			Path:   "migrations/0001_init.sql",
			SHA256: migHashHex,
		})
	}

	// 3. Manifest
	manifest := artifacts.ManifestV1{
		ManifestVersion: 1,
		Runtime:         "cloudflare-worker",
		Entrypoint:      "worker/index.js",
		Bindings: []artifacts.BindingConfig{
			{Name: "DB", Type: "d1", LogicalResource: "primary_database"},
		},
		Migrations: migrations,
	}

	manifestBytes, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("marshal manifest: %v", err)
	}
	writeFile("manifest.json", manifestBytes)

	if err := tw.Close(); err != nil {
		t.Fatalf("close tar writer: %v", err)
	}
	if err := gw.Close(); err != nil {
		t.Fatalf("close gzip writer: %v", err)
	}

	archiveBytes := buf.Bytes()
	hasher.Write(archiveBytes)
	hashHex := hex.EncodeToString(hasher.Sum(nil))

	return ArtifactBundle{
		ArchiveBytes: archiveBytes,
		SHA256:       hashHex,
		ByteSize:     int64(len(archiveBytes)),
		Manifest:     manifest,
	}
}

// SeedWorkspace inserts a workspace into the database and returns its UUID.
func SeedWorkspace(ctx context.Context, db *bun.DB, name, slug string) (uuid.UUID, error) {
	wspUUID, err := uuid.NewV7()
	if err != nil {
		return uuid.Nil, err
	}

	now := time.Now().UTC()
	_, err = db.ExecContext(ctx,
		"INSERT INTO workspaces (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
		wspUUID, name, slug, now, now,
	)
	if err != nil {
		return uuid.Nil, fmt.Errorf("seed workspace: %w", err)
	}

	return wspUUID, nil
}

// SeedApp inserts an app and its default sandbox environment, returning (appUUID, envUUID, error).
func SeedApp(ctx context.Context, db *bun.DB, wspUUID uuid.UUID, name, slug string) (uuid.UUID, uuid.UUID, error) {
	appUUID, err := uuid.NewV7()
	if err != nil {
		return uuid.Nil, uuid.Nil, err
	}
	envUUID, err := uuid.NewV7()
	if err != nil {
		return uuid.Nil, uuid.Nil, err
	}

	now := time.Now().UTC()
	_, err = db.ExecContext(ctx,
		"INSERT INTO apps (id, workspace_id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
		appUUID, wspUUID, name, slug, now, now,
	)
	if err != nil {
		return uuid.Nil, uuid.Nil, fmt.Errorf("seed app: %w", err)
	}

	_, err = db.ExecContext(ctx,
		"INSERT INTO environments (id, app_id, name, is_busy, created_at, updated_at) VALUES (?, ?, 'sandbox', false, ?, ?)",
		envUUID, appUUID, now, now,
	)
	if err != nil {
		return uuid.Nil, uuid.Nil, fmt.Errorf("seed environment: %w", err)
	}

	return appUUID, envUUID, nil
}
