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
func (s *Store) Create(ctx context.Context, tx bun.Tx, p *Preview) error {
	_, err := tx.NewInsert().
		Model(p).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("insert preview: %w", err))
	}
	return nil
}

// SetTargetRevision updates desired_revision_id, increments sync_generation, and sets status to syncing.
// Returns the newly incremented generation.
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
		Returning("sync_generation").
		Scan(ctx, &newGen)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, apperror.NotFound("preview", id.Format(id.PrefixPreview, previewID))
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
		Returning("sync_generation").
		Scan(ctx, &newGen)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, apperror.NotFound("preview", id.Format(id.PrefixPreview, previewID))
		}
		return 0, database.Normalize(fmt.Errorf("resume preview: %w", err))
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
