package previews

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Store handles Bun persistence queries for previews.
type Store struct {
	db *bun.DB
}

// NewStore creates a new Store instance.
func NewStore(db *bun.DB) *Store {
	return &Store{db: db}
}

// GetByID retrieves a preview by its UUID.
func (s *Store) GetByID(ctx context.Context, previewID uuid.UUID) (*Preview, error) {
	p := new(Preview)
	err := s.db.NewSelect().
		Model(p).
		Where("id = ?", previewID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("preview", id.Format(id.PrefixPreview, previewID))
		}
		return nil, database.Normalize(fmt.Errorf("get preview: %w", err))
	}
	return p, nil
}

// GetByAppID retrieves the authoritative preview for an application.
func (s *Store) GetByAppID(ctx context.Context, appID uuid.UUID) (*Preview, error) {
	p := new(Preview)
	err := s.db.NewSelect().
		Model(p).
		Where("app_id = ?", appID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("preview", id.Format(id.PrefixApp, appID))
		}
		return nil, database.Normalize(fmt.Errorf("get preview by app: %w", err))
	}
	return p, nil
}

// Create inserts a new preview entity within an active transaction.
// If a preview already exists for this app, returns PREVIEW_CONFLICT.
func (s *Store) Create(ctx context.Context, tx bun.Tx, p *Preview) error {
	var returnedID uuid.UUID
	err := tx.NewInsert().
		Model(p).
		On("CONFLICT (app_id) DO NOTHING").
		Returning("id").
		Scan(ctx, &returnedID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return apperror.New(apperror.CodePreviewConflict, "preview already exists for this app").
				WithNextActions("preview.inspect")
		}
		return database.Normalize(fmt.Errorf("insert preview: %w", err))
	}
	return nil
}

// SetTargetRevision updates desired_revision_id, increments sync_generation, and sets status to syncing.
// Only valid when preview is in ready, syncing, or error status AND current_revision_id IS NOT NULL.
func (s *Store) SetTargetRevision(ctx context.Context, tx bun.Tx, previewID uuid.UUID, revisionID uuid.UUID) (int64, error) {
	now := time.Now().UTC()
	var newGen int64

	err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("desired_revision_id = ?", revisionID).
		Set("sync_generation = sync_generation + 1").
		Set("status = ?", StatusSyncing).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("status IN (?, ?, ?)", StatusReady, StatusSyncing, StatusError).
		Where("current_revision_id IS NOT NULL").
		Returning("sync_generation").
		Scan(ctx, &newGen)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, apperror.New(apperror.CodePreviewConflict, "preview is not in a valid state for set_revision").
				WithNextActions("preview.inspect")
		}
		return 0, database.Normalize(fmt.Errorf("set target revision: %w", err))
	}

	return newGen, nil
}

// Resume updates desired_revision_id, increments sync_generation, and sets status to starting for a stopped preview.
func (s *Store) Resume(ctx context.Context, tx bun.Tx, previewID uuid.UUID, revisionID uuid.UUID) (int64, error) {
	now := time.Now().UTC()
	var newGen int64

	err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("desired_revision_id = ?", revisionID).
		Set("sync_generation = sync_generation + 1").
		Set("status = ?", StatusStarting).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("status = ?", StatusStopped).
		Returning("sync_generation").
		Scan(ctx, &newGen)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, apperror.New(apperror.CodePreviewConflict, "preview is not in stopped status").
				WithNextActions("preview.inspect", "preview.set_revision")
		}
		return 0, database.Normalize(fmt.Errorf("resume preview: %w", err))
	}

	return newGen, nil
}

// PrepareResetResult holds the atomic outputs from PrepareReset.
type PrepareResetResult struct {
	Generation        int64     `bun:"sync_generation"`
	DesiredRevisionID uuid.UUID `bun:"desired_revision_id"`
}

// PrepareReset increments sync_generation, sets status to syncing, and returns the generation and desired_revision_id.
// Strictly requires ready, syncing, or error status AND current_revision_id IS NOT NULL AND desired_revision_id IS NOT NULL.
func (s *Store) PrepareReset(ctx context.Context, tx bun.Tx, previewID uuid.UUID) (*PrepareResetResult, error) {
	now := time.Now().UTC()
	res := new(PrepareResetResult)

	err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("sync_generation = sync_generation + 1").
		Set("status = ?", StatusSyncing).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("status IN (?, ?, ?)", StatusReady, StatusSyncing, StatusError).
		Where("current_revision_id IS NOT NULL").
		Where("desired_revision_id IS NOT NULL").
		Returning("sync_generation, desired_revision_id").
		Scan(ctx, &res.Generation, &res.DesiredRevisionID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.New(apperror.CodePreviewConflict, "preview is not in a valid state for reset").
				WithNextActions("preview.inspect")
		}
		return nil, database.Normalize(fmt.Errorf("prepare reset: %w", err))
	}

	return res, nil
}

// PrepareRestartResult holds the atomic outputs from PrepareRestart.
type PrepareRestartResult struct {
	Generation        int64     `bun:"sync_generation"`
	CurrentRevisionID uuid.UUID `bun:"current_revision_id"`
}

// PrepareRestart increments sync_generation, sets status to syncing, and returns the generation and current_revision_id.
// Strictly requires ready, syncing, or error status AND current_revision_id IS NOT NULL.
func (s *Store) PrepareRestart(ctx context.Context, tx bun.Tx, previewID uuid.UUID) (*PrepareRestartResult, error) {
	now := time.Now().UTC()
	res := new(PrepareRestartResult)

	err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("sync_generation = sync_generation + 1").
		Set("status = ?", StatusSyncing).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("status IN (?, ?, ?)", StatusReady, StatusSyncing, StatusError).
		Where("current_revision_id IS NOT NULL").
		Returning("sync_generation, current_revision_id").
		Scan(ctx, &res.Generation, &res.CurrentRevisionID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.New(apperror.CodePreviewConflict, "preview is not in a valid state for restart").
				WithNextActions("preview.start")
		}
		return nil, database.Normalize(fmt.Errorf("prepare restart: %w", err))
	}

	return res, nil
}

// PrepareStop increments sync_generation, sets status to stopping, and returns the new generation.
// Strictly requires starting, ready, syncing, or error status.
func (s *Store) PrepareStop(ctx context.Context, tx bun.Tx, previewID uuid.UUID) (int64, error) {
	now := time.Now().UTC()
	var newGen int64

	err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("sync_generation = sync_generation + 1").
		Set("status = ?", StatusStopping).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("status IN (?, ?, ?, ?)", StatusStarting, StatusReady, StatusSyncing, StatusError).
		Returning("sync_generation").
		Scan(ctx, &newGen)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, apperror.New(apperror.CodePreviewConflict, "preview is not in a valid state for stop").
				WithNextActions("preview.inspect")
		}
		return 0, database.Normalize(fmt.Errorf("prepare stop: %w", err))
	}

	return newGen, nil
}

// IncrementGeneration increments the preview generation and updates status within a transaction.
func (s *Store) IncrementGeneration(ctx context.Context, tx bun.Tx, previewID uuid.UUID, newStatus string) (int64, error) {
	now := time.Now().UTC()
	var newGen int64

	err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("sync_generation = sync_generation + 1").
		Set("status = ?", newStatus).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Returning("sync_generation").
		Scan(ctx, &newGen)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, apperror.NotFound("preview", id.Format(id.PrefixPreview, previewID))
		}
		return 0, database.Normalize(fmt.Errorf("increment preview generation: %w", err))
	}

	return newGen, nil
}

// CheckpointReady conditionally updates current_revision_id, status to ready, and url.
// Crucial invariant: only updates if generation and desired_revision_id match the operation's target.
func (s *Store) CheckpointReady(
	ctx context.Context,
	tx bun.Tx,
	previewID uuid.UUID,
	targetRevisionID uuid.UUID,
	generation int64,
	url string,
) (bool, error) {
	now := time.Now().UTC()

	res, err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("current_revision_id = ?", targetRevisionID).
		Set("status = ?", StatusReady).
		Set("url = ?", url).
		Set("last_error_code = NULL").
		Set("last_activity_at = ?", now).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("sync_generation = ?", generation).
		Where("desired_revision_id = ?", targetRevisionID).
		Exec(ctx)
	if err != nil {
		return false, database.Normalize(fmt.Errorf("checkpoint ready: %w", err))
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("check affected rows: %w", err)
	}

	return rows > 0, nil
}

// CheckpointStopped conditionally sets status to stopped if generation matches.
func (s *Store) CheckpointStopped(
	ctx context.Context,
	tx bun.Tx,
	previewID uuid.UUID,
	generation int64,
) (bool, error) {
	now := time.Now().UTC()

	res, err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("status = ?", StatusStopped).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("sync_generation = ?", generation).
		Exec(ctx)
	if err != nil {
		return false, database.Normalize(fmt.Errorf("checkpoint stopped: %w", err))
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("check affected rows: %w", err)
	}

	return rows > 0, nil
}

// CheckpointError conditionally marks status to error if generation matches.
func (s *Store) CheckpointError(
	ctx context.Context,
	tx bun.Tx,
	previewID uuid.UUID,
	generation int64,
	errCode string,
) (bool, error) {
	now := time.Now().UTC()

	res, err := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("status = ?", StatusError).
		Set("last_error_code = ?", errCode).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("sync_generation = ?", generation).
		Exec(ctx)
	if err != nil {
		return false, database.Normalize(fmt.Errorf("checkpoint error: %w", err))
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("check affected rows: %w", err)
	}

	return rows > 0, nil
}

// CheckpointRestarted conditionally updates the preview status after a restart operation without altering current_revision_id.
// If current_revision_id == desired_revision_id, status becomes ready and errors are cleared.
// If current_revision_id != desired_revision_id, status becomes error and last_error_code is set to PREVIEW_NOT_CONVERGED if unset.
func (s *Store) CheckpointRestarted(
	ctx context.Context,
	tx bun.Tx,
	previewID uuid.UUID,
	generation int64,
	url string,
) (bool, error) {
	now := time.Now().UTC()

	upd := tx.NewUpdate().
		Model((*Preview)(nil)).
		Set("status = CASE WHEN current_revision_id = desired_revision_id THEN ? ELSE ? END", StatusReady, StatusError).
		Set("last_error_code = CASE WHEN current_revision_id = desired_revision_id THEN NULL ELSE 'PREVIEW_NOT_CONVERGED' END").
		Set("last_activity_at = ?", now).
		Set("updated_at = ?", now).
		Where("id = ?", previewID).
		Where("sync_generation = ?", generation)

	if url != "" {
		upd = upd.Set("url = ?", url)
	}

	res, err := upd.Exec(ctx)
	if err != nil {
		return false, database.Normalize(fmt.Errorf("checkpoint restarted: %w", err))
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("check affected rows: %w", err)
	}

	return rows > 0, nil
}
