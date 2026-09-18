package source

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
)

func TestPathValidationAndSanitization(t *testing.T) {
	validPaths := []string{
		"src/index.ts",
		"package.json",
		"src/server/routes/notes.ts",
		"public/favicon.ico",
	}

	for _, p := range validPaths {
		cleaned, err := validateAndCleanPath(p)
		if err != nil {
			t.Fatalf("expected path %q to be valid, got error: %v", p, err)
		}
		if cleaned != p {
			t.Fatalf("expected cleaned path to equal %q, got %q", p, cleaned)
		}
	}

	invalidPaths := []string{
		"../escape.ts",
		"../../etc/passwd",
		"/absolute/path.ts",
		".",
		"/",
		"src/../../outside.ts",
	}

	for _, p := range invalidPaths {
		_, err := validateAndCleanPath(p)
		if err == nil {
			t.Fatalf("expected path %q to fail validation, but succeeded", p)
		}
	}
}

func TestManifestDeterministicContentHash(t *testing.T) {
	m1 := &Manifest{
		FormatVersion: 1,
		Files: map[string]ManifestFile{
			"src/b.ts": {Blob: "sha256:bbbb", Size: 20, Mode: "0644"},
			"src/a.ts": {Blob: "sha256:aaaa", Size: 10, Mode: "0644"},
			"package.json": {Blob: "sha256:0000", Size: 50, Mode: "0644"},
		},
	}

	m2 := &Manifest{
		FormatVersion: 1,
		Files: map[string]ManifestFile{
			"package.json": {Blob: "sha256:0000", Size: 50, Mode: "0644"},
			"src/a.ts": {Blob: "sha256:aaaa", Size: 10, Mode: "0644"},
			"src/b.ts": {Blob: "sha256:bbbb", Size: 20, Mode: "0644"},
		},
	}

	hash1, bytes1, err := m1.ComputeContentHash()
	if err != nil {
		t.Fatalf("compute hash m1: %v", err)
	}

	hash2, bytes2, err := m2.ComputeContentHash()
	if err != nil {
		t.Fatalf("compute hash m2: %v", err)
	}

	if hash1 != hash2 {
		t.Fatalf("expected hashes to match regardless of map insertion order, got %q vs %q", hash1, hash2)
	}

	if string(bytes1) != string(bytes2) {
		t.Fatalf("expected canonically serialized manifest bytes to match")
	}

	if !strings.HasPrefix(hash1, "sha256:") {
		t.Fatalf("expected hash to have sha256: prefix, got %q", hash1)
	}
}

type memoryStorage struct {
	blobs     map[string][]byte
	manifests map[string][]byte
}

func newMemoryStorage() *memoryStorage {
	return &memoryStorage{
		blobs:     make(map[string][]byte),
		manifests: make(map[string][]byte),
	}
}

func (m *memoryStorage) PutBlob(ctx context.Context, wsID uuid.UUID, hash string, data []byte) error {
	m.blobs[hash] = data
	return nil
}

func (m *memoryStorage) GetBlob(ctx context.Context, wsID uuid.UUID, hash string) ([]byte, error) {
	data, ok := m.blobs[hash]
	if !ok {
		return nil, apperror.NotFound("blob", hash)
	}
	return data, nil
}

func (m *memoryStorage) PutManifest(ctx context.Context, wsID uuid.UUID, key string, data []byte) error {
	m.manifests[key] = data
	return nil
}

func (m *memoryStorage) GetManifest(ctx context.Context, wsID uuid.UUID, key string) ([]byte, error) {
	data, ok := m.manifests[key]
	if !ok {
		return nil, apperror.NotFound("manifest", key)
	}
	return data, nil
}

func TestApplyOperationsInMemory(t *testing.T) {
	ctx := context.Background()
	wsID := uuid.New()
	memStore := newMemoryStorage()
	svc := &Service{storage: memStore}

	manifest := &Manifest{
		FormatVersion: 1,
		Files:         make(map[string]ManifestFile),
	}

	// 1. Create file
	ops := []FileOperation{
		{Type: "create", Path: "src/index.ts", Content: "console.log('hello');\n"},
		{Type: "create", Path: "src/util.ts", Content: "export const x = 1;\n"},
	}
	if err := svc.applyOperations(ctx, wsID, manifest, ops); err != nil {
		t.Fatalf("apply create operations: %v", err)
	}

	if len(manifest.Files) != 2 {
		t.Fatalf("expected 2 files in manifest, got %d", len(manifest.Files))
	}

	// Duplicate create should fail
	err := svc.applyOperations(ctx, wsID, manifest, []FileOperation{
		{Type: "create", Path: "src/index.ts", Content: "console.log('conflict');"},
	})
	if err == nil {
		t.Fatalf("expected duplicate create to fail, but succeeded")
	}

	// 2. Modify existing file
	err = svc.applyOperations(ctx, wsID, manifest, []FileOperation{
		{Type: "modify", Path: "src/index.ts", Content: "console.log('updated');\n"},
	})
	if err != nil {
		t.Fatalf("apply modify operation: %v", err)
	}

	// Modify non-existent file should fail
	err = svc.applyOperations(ctx, wsID, manifest, []FileOperation{
		{Type: "modify", Path: "does/not/exist.ts", Content: "foo"},
	})
	if err == nil {
		t.Fatalf("expected modify of non-existent file to fail, but succeeded")
	}

	// 3. Rename file
	err = svc.applyOperations(ctx, wsID, manifest, []FileOperation{
		{Type: "rename", OldPath: "src/util.ts", NewPath: "src/utils.ts"},
	})
	if err != nil {
		t.Fatalf("apply rename operation: %v", err)
	}

	if _, exists := manifest.Files["src/util.ts"]; exists {
		t.Fatalf("expected old path src/util.ts to be removed")
	}
	if _, exists := manifest.Files["src/utils.ts"]; !exists {
		t.Fatalf("expected new path src/utils.ts to exist")
	}

	// 4. Delete file
	err = svc.applyOperations(ctx, wsID, manifest, []FileOperation{
		{Type: "delete", Path: "src/utils.ts"},
	})
	if err != nil {
		t.Fatalf("apply delete operation: %v", err)
	}

	if len(manifest.Files) != 1 {
		t.Fatalf("expected 1 file remaining, got %d", len(manifest.Files))
	}
}

func TestWorkspaceLimitsEnforcement(t *testing.T) {
	manifest := &Manifest{
		FormatVersion: 1,
		Files:         make(map[string]ManifestFile),
	}

	// Size overflow check
	manifest.Files["huge.bin"] = ManifestFile{
		Blob: "sha256:fake",
		Size: MaxTotalLogicalSize + 1,
		Mode: "0644",
	}

	err := validateWorkspaceLimits(manifest)
	if err == nil {
		t.Fatalf("expected limit validation to fail when total size exceeds MaxTotalLogicalSize")
	}
}
