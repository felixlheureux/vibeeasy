package audit

import (
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
)

// AuditLog represents a persistent, immutable record of a security or operational event.
type AuditLog struct {
	bun.BaseModel `bun:"table:audit_logs,alias:al"`

	ID           uuid.UUID      `bun:"id,pk,type:uuid"`
	WorkspaceID  uuid.UUID      `bun:"workspace_id,type:uuid"`
	ActorID      string         `bun:"actor_id"`
	ActorType    string         `bun:"actor_type"`
	Action       string         `bun:"action"`
	ResourceType string         `bun:"resource_type"`
	ResourceID   string         `bun:"resource_id"`
	Metadata     map[string]any `bun:"metadata,type:jsonb"`
	RequestID    string         `bun:"request_id"`
	CreatedAt    time.Time      `bun:"created_at"`
}
