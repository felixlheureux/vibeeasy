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
	"github.com/vibeeasy/platform/internal/platform/clock"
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
	ReclaimExpired(ctx context.Context, before time.Time) (int64, error)
}

// SQLStore implements Store backed by PostgreSQL via Bun.
type SQLStore struct {
	db  *bun.DB
	clk clock.Clock
}

// NewSQLStore creates a new SQLStore.
func NewSQLStore(db *bun.DB) *SQLStore {
	return &SQLStore{db: db, clk: clock.New()}
}

// NewSQLStoreWithClock creates a SQLStore using an explicit clock.
func NewSQLStoreWithClock(db *bun.DB, clk clock.Clock) *SQLStore {
	if clk == nil {
		clk = clock.New()
	}
	return &SQLStore{db: db, clk: clk}
}

// Get fetches an existing idempotency record by workspace, action, and client key.
// Returns nil if no record exists or if the record has expired.
func (s *SQLStore) Get(ctx context.Context, workspaceID uuid.UUID, action, key string) (*Record, error) {
	now := time.Now().UTC()
	if s.clk != nil {
		now = s.clk.Now()
	}

	record := new(Record)
	err := s.db.NewSelect().
		Model(record).
		Where("workspace_id = ?", workspaceID).
		Where("action = ?", action).
		Where("key = ?", key).
		Where("expires_at > ?", now).
		Scan(ctx)

	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, database.Normalize(fmt.Errorf("get idempotency record: %w", err))
	}

	return record, nil
}

// Save inserts or updates an idempotency record within an active transaction.
// If an expired record exists under the same key, it is overwritten.
func (s *SQLStore) Save(ctx context.Context, tx bun.Tx, record *Record) error {
	_, err := tx.NewInsert().
		Model(record).
		On("CONFLICT (workspace_id, action, key) DO UPDATE").
		Set("id = EXCLUDED.id").
		Set("actor_id = EXCLUDED.actor_id").
		Set("request_fingerprint = EXCLUDED.request_fingerprint").
		Set("result_type = EXCLUDED.result_type").
		Set("result_id = EXCLUDED.result_id").
		Set("response_payload = EXCLUDED.response_payload").
		Set("created_at = EXCLUDED.created_at").
		Set("expires_at = EXCLUDED.expires_at").
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("save idempotency record: %w", err))
	}
	return nil
}

// ReclaimExpired deletes all idempotency records that expired prior to the given timestamp.
func (s *SQLStore) ReclaimExpired(ctx context.Context, before time.Time) (int64, error) {
	res, err := s.db.NewDelete().
		Model((*Record)(nil)).
		Where("expires_at <= ?", before).
		Exec(ctx)
	if err != nil {
		return 0, database.Normalize(fmt.Errorf("reclaim expired idempotency records: %w", err))
	}
	return res.RowsAffected()
}
