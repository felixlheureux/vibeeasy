package source

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
)

// Manifest represents the canonical immutable file tree manifest for a revision.
type Manifest struct {
	FormatVersion   int                     `json:"format_version"`
	ManifestVersion int                     `json:"manifest_version,omitempty"`
	Files           map[string]ManifestFile `json:"files"`
}

// ManifestFile describes an individual file within the manifest.
type ManifestFile struct {
	Blob string `json:"blob"` // "sha256:<hex>"
	Size int64  `json:"size"`
	Mode string `json:"mode"` // e.g. "0644"
}

// ComputeContentHash deterministically computes the SHA-256 tree digest of a manifest.
// In Go, json.Marshal on map[string]T sorts keys lexicographically by default.
func (m *Manifest) ComputeContentHash() (string, []byte, error) {
	formatVer := m.FormatVersion
	if formatVer <= 0 {
		formatVer = 1
	}

	payload := struct {
		FormatVersion int                     `json:"format_version"`
		Files         map[string]ManifestFile `json:"files"`
	}{
		FormatVersion: formatVer,
		Files:         m.Files,
	}

	data, err := json.Marshal(payload)
	if err != nil {
		return "", nil, fmt.Errorf("marshal canonical manifest: %w", err)
	}

	h := sha256.Sum256(data)
	treeDigest := "sha256:" + hex.EncodeToString(h[:])
	return treeDigest, data, nil
}

// Storage abstracts persistence of immutable blobs and manifests.
// Tenant scoping is strictly enforced per workspace_id.
type Storage interface {
	PutBlob(ctx context.Context, workspaceID uuid.UUID, hash string, data []byte) error
	GetBlob(ctx context.Context, workspaceID uuid.UUID, hash string) ([]byte, error)
	PutManifest(ctx context.Context, workspaceID uuid.UUID, key string, data []byte) error
	GetManifest(ctx context.Context, workspaceID uuid.UUID, key string) ([]byte, error)
}

// LocalStorage implements Storage backed by the local filesystem.
// Scopes blobs to blobs/{workspace_id}/{hash} and manifests to manifests/{workspace_id}/{key}.json.
type LocalStorage struct {
	baseDir string
}

// NewLocalStorage initializes local storage with blobs and manifests directories.
func NewLocalStorage(baseDir string) (*LocalStorage, error) {
	if baseDir == "" {
		baseDir = ".data/source"
	}

	if err := os.MkdirAll(filepath.Join(baseDir, "blobs"), 0755); err != nil {
		return nil, fmt.Errorf("create blobs root dir: %w", err)
	}
	if err := os.MkdirAll(filepath.Join(baseDir, "manifests"), 0755); err != nil {
		return nil, fmt.Errorf("create manifests root dir: %w", err)
	}

	return &LocalStorage{
		baseDir: baseDir,
	}, nil
}

// PutBlob stores an immutable blob addressed by its hash scoped to workspaceID.
func (s *LocalStorage) PutBlob(ctx context.Context, workspaceID uuid.UUID, hash string, data []byte) error {
	cleanHash := strings.TrimPrefix(hash, "sha256:")
	tenantDir := filepath.Join(s.baseDir, "blobs", workspaceID.String())
	if err := os.MkdirAll(tenantDir, 0755); err != nil {
		return fmt.Errorf("create tenant blobs dir: %w", err)
	}

	path := filepath.Join(tenantDir, cleanHash)
	if _, err := os.Stat(path); err == nil {
		return nil // Already stored
	}

	tmpPath := path + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0644); err != nil {
		return fmt.Errorf("write blob temp: %w", err)
	}

	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("rename blob: %w", err)
	}

	return nil
}

// GetBlob retrieves a stored blob by its hash within the workspace namespace.
func (s *LocalStorage) GetBlob(ctx context.Context, workspaceID uuid.UUID, hash string) ([]byte, error) {
	cleanHash := strings.TrimPrefix(hash, "sha256:")
	path := filepath.Join(s.baseDir, "blobs", workspaceID.String(), cleanHash)
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read blob %s for workspace %s: %w", hash, workspaceID, err)
	}
	return data, nil
}

// PutManifest stores an immutable manifest JSON under storage key scoped to workspaceID.
func (s *LocalStorage) PutManifest(ctx context.Context, workspaceID uuid.UUID, key string, data []byte) error {
	cleanKey := strings.TrimSuffix(key, ".json")
	tenantDir := filepath.Join(s.baseDir, "manifests", workspaceID.String())
	if err := os.MkdirAll(tenantDir, 0755); err != nil {
		return fmt.Errorf("create tenant manifests dir: %w", err)
	}

	path := filepath.Join(tenantDir, cleanKey+".json")
	if _, err := os.Stat(path); err == nil {
		return nil // Already stored
	}

	tmpPath := path + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0644); err != nil {
		return fmt.Errorf("write manifest temp: %w", err)
	}

	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("rename manifest: %w", err)
	}

	return nil
}

// GetManifest retrieves a stored manifest by storage key within the workspace namespace.
func (s *LocalStorage) GetManifest(ctx context.Context, workspaceID uuid.UUID, key string) ([]byte, error) {
	path := filepath.Join(s.baseDir, "manifests", workspaceID.String(), key+".json")
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read manifest %s for workspace %s: %w", key, workspaceID, err)
	}
	return data, nil
}
