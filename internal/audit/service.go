package audit

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Entry defines the parameters for creating an audit log entry.
type Entry struct {
	WorkspaceID  uuid.UUID
	Actor        identity.Actor
	Action       string
	ResourceType string
	ResourceID   string
	Metadata     map[string]any
	RequestID    string
}

// Service manages persistent audit logging across the platform.
type Service struct {
	db *bun.DB
}

// NewService creates a new audit Service.
func NewService(db *bun.DB) *Service {
	return &Service{db: db}
}

// Record inserts an audit entry within an active database transaction.
func (s *Service) Record(ctx context.Context, tx bun.Tx, entry Entry) error {
	id, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate audit log id: %w", err)
	}

	record := &AuditLog{
		ID:           id,
		WorkspaceID:  entry.WorkspaceID,
		ActorID:      entry.Actor.ID,
		ActorType:    string(entry.Actor.Type),
		Action:       entry.Action,
		ResourceType: entry.ResourceType,
		ResourceID:   entry.ResourceID,
		Metadata:     entry.Metadata,
		RequestID:    entry.RequestID,
		CreatedAt:    time.Now().UTC(),
	}

	_, err = tx.NewInsert().
		Model(record).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("insert audit log: %w", err))
	}

	return nil
}

// RecordStandalone inserts an audit entry in a dedicated transaction.
func (s *Service) RecordStandalone(ctx context.Context, entry Entry) error {
	return database.RunInTx(ctx, s.db, func(ctx context.Context, tx bun.Tx) error {
		return s.Record(ctx, tx, entry)
	})
}
