package source

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/outbox"
)

// Store handles persistence operations for source workspaces and revisions.
type Store struct {
	db *bun.DB
}

// NewStore creates a new Store instance.
func NewStore(db *bun.DB) *Store {
	return &Store{db: db}
}

// GetWorkspaceByAppID fetches the source workspace for a given application.
func (s *Store) GetWorkspaceByAppID(ctx context.Context, appID uuid.UUID) (*SourceWorkspace, error) {
	ws := new(SourceWorkspace)
	err := s.db.NewSelect().
		Model(ws).
		Where("app_id = ?", appID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("source_workspace", id.Format(id.PrefixApp, appID))
		}
		return nil, fmt.Errorf("query source workspace by app: %w", err)
	}
	return ws, nil
}

// GetWorkspaceByID fetches a source workspace by its ID.
func (s *Store) GetWorkspaceByID(ctx context.Context, id uuid.UUID) (*SourceWorkspace, error) {
	ws := new(SourceWorkspace)
	err := s.db.NewSelect().
		Model(ws).
		Where("id = ?", id).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("source_workspace", id.String())
		}
		return nil, fmt.Errorf("query source workspace by id: %w", err)
	}
	return ws, nil
}

// CreateWorkspace inserts a new source workspace record.
func (s *Store) CreateWorkspace(ctx context.Context, ws *SourceWorkspace) error {
	_, err := s.db.NewInsert().
		Model(ws).
		Exec(ctx)
	if err != nil {
		return fmt.Errorf("insert source workspace: %w", err)
	}
	return nil
}

// GetRevision fetches an immutable source revision by its ID.
func (s *Store) GetRevision(ctx context.Context, revID uuid.UUID) (*SourceRevision, error) {
	rev := new(SourceRevision)
	err := s.db.NewSelect().
		Model(rev).
		Where("id = ?", revID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("source_revision", id.Format(id.PrefixRevision, revID))
		}
		return nil, fmt.Errorf("query source revision: %w", err)
	}
	return rev, nil
}

// ListRevisions lists source revisions for a workspace ordered from newest to oldest.
func (s *Store) ListRevisions(ctx context.Context, srcWsID uuid.UUID, limit int, startingAfter *uuid.UUID) ([]SourceRevision, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	query := s.db.NewSelect().
		Model((*SourceRevision)(nil)).
		Where("source_workspace_id = ?", srcWsID).
		Order("created_at DESC")

	if startingAfter != nil {
		// Seek pagination based on creation timestamp
		cursorRev := new(SourceRevision)
		err := s.db.NewSelect().
			Model(cursorRev).
			Where("id = ?", *startingAfter).
			Scan(ctx)
		if err == nil {
			query = query.Where("created_at < ?", cursorRev.CreatedAt)
		}
	}

	var revisions []SourceRevision
	err := query.Limit(limit).Scan(ctx, &revisions)
	if err != nil {
		return nil, fmt.Errorf("list source revisions: %w", err)
	}

	return revisions, nil
}

// CommitRevisionTx atomically inserts the new revision and advances the workspace head_revision_id
// using optimistic concurrency (verifying previous head matches expected prevHeadRevID).
func (s *Store) CommitRevisionTx(ctx context.Context, rev *SourceRevision, prevHeadRevID *uuid.UUID, onCommitInTx func(ctx context.Context, tx bun.Tx) error) error {
	return s.db.RunInTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted}, func(ctx context.Context, tx bun.Tx) error {
		// 1. Insert revision record
		_, err := tx.NewInsert().
			Model(rev).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("insert source revision: %w", err)
		}

		// 2. Conditionally update workspace head_revision_id
		now := time.Now()
		updateQuery := tx.NewUpdate().
			Model((*SourceWorkspace)(nil)).
			Set("head_revision_id = ?", rev.ID).
			Set("updated_at = ?", now).
			Where("id = ?", rev.SourceWorkspaceID)

		if prevHeadRevID == nil {
			updateQuery = updateQuery.Where("head_revision_id IS NULL")
		} else {
			updateQuery = updateQuery.Where("head_revision_id = ?", *prevHeadRevID)
		}

		res, err := updateQuery.Exec(ctx)
		if err != nil {
			return fmt.Errorf("advance workspace head revision: %w", err)
		}

		rows, err := res.RowsAffected()
		if err != nil {
			return fmt.Errorf("check rows affected: %w", err)
		}

		if rows == 0 {
			return apperror.New(
				apperror.CodeSourceRevisionConflict,
				"source revision conflict: base revision is stale, another edit moved head first",
			)
		}

		// 3. Optional in-transaction operations (e.g. idempotency record)
		if onCommitInTx != nil {
			if err := onCommitInTx(ctx, tx); err != nil {
				return err
			}
		}

		// 4. Enqueue transactional outbox event for audit/indexing
		err = outbox.Enqueue(
			ctx,
			tx,
			TopicSourceRevision,
			rev.ID,
			EventTypeRevisionCreated,
			map[string]any{
				"revision_id":         id.Format(id.PrefixRevision, rev.ID),
				"source_workspace_id": id.Format(id.PrefixSource, rev.SourceWorkspaceID),
				"content_hash":        rev.ContentHash,
				"created_by":          rev.CreatedBy,
			},
			nil,
		)
		if err != nil {
			return fmt.Errorf("enqueue outbox event for source revision: %w", err)
		}

		return nil
	})
}
