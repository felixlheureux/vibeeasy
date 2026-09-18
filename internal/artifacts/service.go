package artifacts

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

type appRecord struct {
	bun.BaseModel `bun:"table:apps,alias:a"`

	ID          uuid.UUID `bun:"id,pk,type:uuid"`
	WorkspaceID uuid.UUID `bun:"workspace_id,type:uuid"`
}

// Service provides application operations for artifacts.
type Service struct {
	db      *bun.DB
	storage Storage
	clock   clock.Clock
}

// NewService constructs an artifact Service.
func NewService(db *bun.DB, storage Storage, clock clock.Clock) *Service {
	return &Service{
		db:      db,
		storage: storage,
		clock:   clock,
	}
}

// Upload processes a streaming archive, validates its manifest, deduplicates, and finalizes the artifact.
func (s *Service) Upload(
	ctx context.Context,
	actor identity.Actor,
	appID uuid.UUID,
	stream io.Reader,
) (*Artifact, error) {
	if stream == nil {
		return nil, apperror.Validation("upload stream is required", map[string]string{"stream": "must not be nil"})
	}
	if appID == uuid.Nil {
		return nil, apperror.Validation("app_id is required", map[string]string{"app_id": "must not be empty"})
	}

	// 1. Resolve app and authorize actor
	app := new(appRecord)
	err := s.db.NewSelect().
		Model(app).
		Where("id = ?", appID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.New(apperror.CodeAppNotFound, "app not found")
		}
		return nil, database.Normalize(fmt.Errorf("lookup app for artifact upload: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, app.WorkspaceID)
	appPrefixed := id.Format(id.PrefixApp, app.ID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "app", appPrefixed); err != nil {
		return nil, err
	}

	// 2. Stream upload to temporary storage location and compute SHA-256
	tempPath, hash, size, err := s.storage.SaveTemp(ctx, stream)
	if err != nil {
		return nil, fmt.Errorf("stream artifact to temporary storage: %w", err)
	}

	// Ensure temporary file is purged if upload fails or is deduplicated
	success := false
	defer func() {
		if !success {
			_ = s.storage.Remove(ctx, tempPath)
		}
	}()

	// 3. Deduplication: Check if identical artifact already exists in ready state for this app
	existing := new(Artifact)
	err = s.db.NewSelect().
		Model(existing).
		Where("workspace_id = ?", app.WorkspaceID).
		Where("app_id = ?", appID).
		Where("sha256 = ?", hash).
		Where("status = ?", StatusReady).
		Scan(ctx)
	if err == nil {
		// Existing artifact matches content hash for this app; return without re-storing
		return existing, nil
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, database.Normalize(fmt.Errorf("check artifact deduplication: %w", err))
	}

	// 4. Inspect archive and validate manifest, entrypoint, and migration checksums
	file, err := os.Open(tempPath)
	if err != nil {
		return nil, fmt.Errorf("open temporary artifact archive for inspection: %w", err)
	}
	inspection, err := InspectTarGz(file)
	_ = file.Close()
	if err != nil {
		return nil, err
	}

	// 5. Finalize artifact storage atomically to content-addressed path
	finalPath, err := s.storage.Finalize(ctx, tempPath, hash)
	if err != nil {
		return nil, fmt.Errorf("finalize artifact storage: %w", err)
	}
	success = true

	// 6. Persist artifact record in PostgreSQL with status 'ready'
	now := s.clock.Now().UTC()
	artID, err := uuid.NewV7()
	if err != nil {
		return nil, fmt.Errorf("generate artifact id: %w", err)
	}

	artifact := &Artifact{
		ID:              artID,
		WorkspaceID:     app.WorkspaceID,
		AppID:           appID,
		SHA256:          hash,
		ByteSize:        size,
		ManifestVersion: inspection.Manifest.ManifestVersion,
		Manifest:        inspection.Raw,
		Status:          StatusReady,
		StoragePath:     finalPath,
		CreatedAt:       now,
		FinalizedAt:     &now,
	}

	_, err = s.db.NewInsert().
		Model(artifact).
		Exec(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("insert artifact record: %w", err))
	}

	return artifact, nil
}

// Get retrieves an artifact by ID and verifies caller authorization.
func (s *Service) Get(ctx context.Context, actor identity.Actor, artifactID uuid.UUID) (*Artifact, error) {
	artifact := new(Artifact)
	err := s.db.NewSelect().
		Model(artifact).
		Where("id = ?", artifactID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.New(apperror.CodeArtifactNotFound, "artifact not found")
		}
		return nil, database.Normalize(fmt.Errorf("get artifact: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, artifact.WorkspaceID)
	artPrefixed := id.Format(id.PrefixArtifact, artifactID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "artifact", artPrefixed); err != nil {
		return nil, err
	}

	return artifact, nil
}

// ListByApp returns all finalized artifacts for an application.
func (s *Service) ListByApp(ctx context.Context, actor identity.Actor, appID uuid.UUID) ([]Artifact, error) {
	app := new(appRecord)
	err := s.db.NewSelect().
		Model(app).
		Where("id = ?", appID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.New(apperror.CodeAppNotFound, "app not found")
		}
		return nil, database.Normalize(fmt.Errorf("lookup app: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, app.WorkspaceID)
	appPrefixed := id.Format(id.PrefixApp, app.ID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "app", appPrefixed); err != nil {
		return nil, err
	}

	var artifacts []Artifact
	err = s.db.NewSelect().
		Model(&artifacts).
		Where("app_id = ?", appID).
		Order("created_at DESC").
		Scan(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("list artifacts by app: %w", err))
	}

	return artifacts, nil
}
