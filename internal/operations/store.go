package operations

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
)

// ErrFencedOut indicates that this worker has been superseded by a higher lease generation.
var ErrFencedOut = errors.New("worker has been fenced out by a newer lease generation")

// Store manages durable persistence and fenced step checkpointing for operations.
type Store struct {
	db *bun.DB
}

// NewStore creates an operations Store.
func NewStore(db *bun.DB) *Store {
	return &Store{db: db}
}

// CheckpointStep atomically commits a step's progress and updates operation phase
// under the caller's active lease generation. Fails with ErrFencedOut if superseded.
func (s *Store) CheckpointStep(
	ctx context.Context,
	opID uuid.UUID,
	stepName string,
	stepStatus string,
	currentPhase string,
	opStatus string,
	leaseOwner string,
	leaseGen int,
	input map[string]any,
	output map[string]any,
	errorCode *string,
	errorMessage *string,
) error {
	return database.RunInTx(ctx, s.db, func(ctx context.Context, tx bun.Tx) error {
		return s.CheckpointStepTx(ctx, tx, opID, stepName, stepStatus, currentPhase, opStatus, leaseOwner, leaseGen, input, output, errorCode, errorMessage)
	})
}

// CheckpointStepTx commits a step's progress and updates operation phase within an existing transaction.
func (s *Store) CheckpointStepTx(
	ctx context.Context,
	tx bun.Tx,
	opID uuid.UUID,
	stepName string,
	stepStatus string,
	currentPhase string,
	opStatus string,
	leaseOwner string,
	leaseGen int,
	input map[string]any,
	output map[string]any,
	errorCode *string,
	errorMessage *string,
) error {
	now := time.Now().UTC()

	// 1. Checkpoint and fence verify on operations table
	upd := tx.NewUpdate().
		Model((*Operation)(nil)).
		Set("current_phase = ?", currentPhase).
		Where("id = ?", opID).
		Where("lease_owner = ?", leaseOwner).
		Where("lease_generation = ?", leaseGen)

	if opStatus != "" {
		upd = upd.Set("status = ?", opStatus)
		if opStatus == StatusSucceeded || opStatus == StatusFailed || opStatus == StatusCancelled {
			upd = upd.Set("completed_at = ?", now)
		}
		if opStatus == StatusFailed {
			if errorCode != nil {
				upd = upd.Set("error_code = ?", *errorCode)
			}
			if errorMessage != nil {
				upd = upd.Set("error_message = ?", *errorMessage)
			}
		}
	}

	res, err := upd.Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("update operation checkpoint: %w", err))
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("check operation update rows: %w", err)
	}
	if rows == 0 {
		return ErrFencedOut
	}

	// 2. Upsert step record
	stepID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate step id: %w", err)
	}

	step := &OperationStep{
		ID:          stepID,
		OperationID: opID,
		Name:        stepName,
		Status:      stepStatus,
		Attempt:     1,
		StartedAt:   &now,
		Input:       input,
		Output:      output,
		ErrorCode:   errorCode,
	}
	if stepStatus == StatusSucceeded || stepStatus == StatusFailed {
		step.CompletedAt = &now
	}

	_, err = tx.NewInsert().
		Model(step).
		On("CONFLICT (operation_id, name) DO UPDATE").
		Set("status = EXCLUDED.status").
		Set("output = EXCLUDED.output").
		Set("completed_at = EXCLUDED.completed_at").
		Set("error_code = EXCLUDED.error_code").
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("upsert operation step: %w", err))
	}

	return nil
}

// GetStepRecords returns all recorded step checkpoints for an operation.
func (s *Store) GetStepRecords(ctx context.Context, opID uuid.UUID) ([]OperationStep, error) {
	var steps []OperationStep
	err := s.db.NewSelect().
		Model(&steps).
		Where("operation_id = ?", opID).
		Order("started_at ASC").
		Scan(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("select operation steps: %w", err))
	}
	return steps, nil
}

// GetByID retrieves an operation by ID.
func (s *Store) GetByID(ctx context.Context, opID uuid.UUID) (*Operation, error) {
	op := new(Operation)
	err := s.db.NewSelect().
		Model(op).
		Where("id = ?", opID).
		Scan(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("select operation: %w", err))
	}
	return op, nil
}
