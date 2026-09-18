package operations

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Service provides domain queries and commands for operations.
type Service struct {
	db    *bun.DB
	store *Store
}

// NewService creates an operations Service.
func NewService(db *bun.DB, store *Store) *Service {
	return &Service{
		db:    db,
		store: store,
	}
}

// Get retrieves an operation by ID and validates caller tenant authorization.
func (s *Service) Get(ctx context.Context, actor identity.Actor, opID uuid.UUID) (*Operation, error) {
	op := new(Operation)
	err := s.db.NewSelect().
		Model(op).
		Where("id = ?", opID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.New(apperror.CodeOperationNotFound, "operation not found")
		}
		return nil, database.Normalize(fmt.Errorf("get operation: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, op.WorkspaceID)
	opPrefixed := id.Format(id.PrefixOperation, opID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "operation", opPrefixed); err != nil {
		return nil, err
	}

	return op, nil
}

// GetSteps returns the execution checkpoints for an operation after verifying access.
func (s *Service) GetSteps(ctx context.Context, actor identity.Actor, opID uuid.UUID) ([]OperationStep, error) {
	op, err := s.Get(ctx, actor, opID)
	if err != nil {
		return nil, err
	}

	return s.store.GetStepRecords(ctx, op.ID)
}

// Cancel requests graceful cancellation of an active or pending operation.
func (s *Service) Cancel(ctx context.Context, actor identity.Actor, opID uuid.UUID) error {
	op, err := s.Get(ctx, actor, opID)
	if err != nil {
		return err
	}

	if op.Status != StatusPending && op.Status != StatusRunning && op.Status != StatusWaiting {
		return apperror.New(
			apperror.CodeInvalidState,
			fmt.Sprintf("cannot cancel operation in %q status", op.Status),
		)
	}

	_, err = s.db.NewUpdate().
		Model((*Operation)(nil)).
		Set("cancellation_requested = true").
		Where("id = ?", op.ID).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("request operation cancellation: %w", err))
	}

	return nil
}
