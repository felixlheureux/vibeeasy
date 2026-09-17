package worker

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
)

// ErrFencedOut indicates that another worker has claimed the operation lease
// with a higher generation number, requiring this worker to abort immediately.
var ErrFencedOut = errors.New("worker has been fenced out by a newer lease generation")

// OperationStatus represents valid lifecycle statuses for operations.
type OperationStatus string

const (
	StatusPending   OperationStatus = "pending"
	StatusRunning   OperationStatus = "running"
	StatusSucceeded OperationStatus = "succeeded"
	StatusFailed    OperationStatus = "failed"
	StatusCancelled OperationStatus = "cancelled"
)

// Operation is the database model representation of an operation.
type Operation struct {
	bun.BaseModel `bun:"table:operations,alias:op"`

	ID              uuid.UUID       `bun:"id,pk,type:uuid"`
	LeaseOwner      *string         `bun:"lease_owner"`
	LeaseExpiresAt  *time.Time      `bun:"lease_expires_at"`
	LeaseGeneration int             `bun:"lease_generation"`
	Status          OperationStatus `bun:"status"`
	StartedAt       *time.Time      `bun:"started_at"`
}

// LeaseManager coordinates monotonic operation leases and heartbeat extensions.
type LeaseManager struct {
	db       *bun.DB
	workerID string
	duration time.Duration
}

// NewLeaseManager creates a LeaseManager.
func NewLeaseManager(db *bun.DB, workerID string, duration time.Duration) *LeaseManager {
	if duration <= 0 {
		duration = 30 * time.Second
	}
	return &LeaseManager{
		db:       db,
		workerID: workerID,
		duration: duration,
	}
}

// AcquireLease attempts to claim an unowned or expired operation lease.
// It increments lease_generation and returns the new monotonic generation number.
func (lm *LeaseManager) AcquireLease(ctx context.Context, operationID uuid.UUID) (int, error) {
	now := time.Now().UTC()
	expiresAt := now.Add(lm.duration)

	var newGeneration int
	err := lm.db.NewUpdate().
		Model((*Operation)(nil)).
		Set("lease_owner = ?", lm.workerID).
		Set("lease_expires_at = ?", expiresAt).
		Set("lease_generation = lease_generation + 1").
		Set("status = ?", StatusRunning).
		Set("started_at = COALESCE(started_at, ?)", now).
		Where("id = ?", operationID).
		Where("lease_expires_at IS NULL OR lease_expires_at <= ?", now).
		Where("status IN (?)", bun.List([]OperationStatus{StatusPending, StatusRunning})).
		Returning("lease_generation").
		Scan(ctx, &newGeneration)
	if err != nil {
		return 0, database.Normalize(fmt.Errorf("acquire operation lease: %w", err))
	}

	return newGeneration, nil
}

// ExtendLease extends the expiration of an existing lease, verifying that both
// lease_owner and lease_generation match. If 0 rows are updated, the worker is fenced out.
func (lm *LeaseManager) ExtendLease(ctx context.Context, operationID uuid.UUID, generation int) error {
	now := time.Now().UTC()
	expiresAt := now.Add(lm.duration)

	res, err := lm.db.NewUpdate().
		Model((*Operation)(nil)).
		Set("lease_expires_at = ?", expiresAt).
		Where("id = ?", operationID).
		Where("lease_owner = ?", lm.workerID).
		Where("lease_generation = ?", generation).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("extend operation lease: %w", err))
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("check rows affected: %w", err)
	}

	if rows == 0 {
		return ErrFencedOut
	}

	return nil
}

// ReleaseLease releases the lease upon successful operation completion or termination.
func (lm *LeaseManager) ReleaseLease(ctx context.Context, operationID uuid.UUID, generation int) error {
	_, err := lm.db.NewUpdate().
		Model((*Operation)(nil)).
		Set("lease_owner = NULL").
		Set("lease_expires_at = NULL").
		Where("id = ?", operationID).
		Where("lease_owner = ?", lm.workerID).
		Where("lease_generation = ?", generation).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("release operation lease: %w", err))
	}

	return nil
}
