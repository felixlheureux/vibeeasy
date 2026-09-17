package artifacts

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Artifact lifecycle statuses
const (
	StatusUploading = "uploading"
	StatusReady     = "ready"
	StatusFailed    = "failed"
)

// Artifact represents an immutable, content-addressed application bundle.
type Artifact struct {
	bun.BaseModel `bun:"table:artifacts,alias:art"`

	ID              uuid.UUID      `bun:"id,pk,type:uuid"`
	WorkspaceID     uuid.UUID      `bun:"workspace_id,type:uuid"`
	AppID           uuid.UUID      `bun:"app_id,type:uuid"`
	SHA256          string         `bun:"sha256"`
	ByteSize        int64          `bun:"byte_size"`
	ManifestVersion int            `bun:"manifest_version"`
	Manifest        map[string]any `bun:"manifest,type:jsonb"`
	Status          string         `bun:"status"`
	StoragePath     string         `bun:"storage_path"`
	CreatedAt       time.Time      `bun:"created_at"`
	FinalizedAt     *time.Time     `bun:"finalized_at"`
}

// PublicID returns the prefixed public identifier (e.g. "art_01k...").
func (a *Artifact) PublicID() string {
	return id.Format(id.PrefixArtifact, a.ID)
}

// ManifestTyped decodes the untyped jsonb manifest map into a strongly typed ManifestV1.
func (a *Artifact) ManifestTyped() (*ManifestV1, error) {
	bytes, err := json.Marshal(a.Manifest)
	if err != nil {
		return nil, fmt.Errorf("marshal manifest map: %w", err)
	}

	var m ManifestV1
	if err := json.Unmarshal(bytes, &m); err != nil {
		return nil, fmt.Errorf("unmarshal manifest: %w", err)
	}

	return &m, nil
}
