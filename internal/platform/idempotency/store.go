package idempotency

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
)

// Record represents a persisted idempotency outcome.
type Record struct {
	bun.BaseModel `bun:"table:idempotency_records,alias:ir"`

	ID                 uuid.UUID `bun:"id,pk,type:uuid"`
	WorkspaceID        uuid.UUID `bun:"workspace_id,type:uuid"`
	ActorID            string    `bun:"actor_id"`
	Action             string    `bun:"action"`
	Key                string    `bun:"key"`
	RequestFingerprint string    `bun:"request_fingerprint"`
	ResultType         string          `bun:"result_type"`
	ResultID           uuid.UUID       `bun:"result_id,type:uuid"`
	ResponsePayload    json.RawMessage `bun:"response_payload,type:jsonb"`
	CreatedAt          time.Time       `bun:"created_at"`
	ExpiresAt          time.Time `bun:"expires_at"`
}

// Store defines persistence operations for idempotency records.
type Store interface {
	Get(ctx context.Context, workspaceID uuid.UUID, action, key string) (*Record, error)
	Save(ctx context.Context, tx bun.Tx, record *Record) error
}

// SQLStore implements Store backed by PostgreSQL via Bun.
type SQLStore struct {
	db *bun.DB
}

// NewSQLStore creates a new SQLStore.
func NewSQLStore(db *bun.DB) *SQLStore {
	return &SQLStore{db: db}
}

// Get fetches an existing idempotency record by workspace, action, and client key.
// Returns nil if no record exists or if the record has expired.
func (s *SQLStore) Get(ctx context.Context, workspaceID uuid.UUID, action, key string) (*Record, error) {
	record := new(Record)
	err := s.db.NewSelect().
		Model(record).
		Where("workspace_id = ?", workspaceID).
		Where("action = ?", action).
		Where("key = ?", key).
		Where("expires_at > ?", time.Now().UTC()).
		Scan(ctx)

	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, database.Normalize(fmt.Errorf("get idempotency record: %w", err))
	}

	return record, nil
}

// Save inserts an idempotency record within an active transaction.
func (s *SQLStore) Save(ctx context.Context, tx bun.Tx, record *Record) error {
	_, err := tx.NewInsert().
		Model(record).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("save idempotency record: %w", err))
	}
	return nil
}
