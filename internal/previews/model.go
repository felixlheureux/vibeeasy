package previews

import (
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Preview lifecycle statuses
const (
	StatusStarting = "starting"
	StatusReady    = "ready"
	StatusSyncing  = "syncing"
	StatusError    = "error"
	StatusStopping = "stopping"
	StatusStopped  = "stopped"
)

// Preview access policies
const (
	AccessPolicyPrivate   = "private"
	AccessPolicyShareable = "shareable"
	AccessPolicyPublic    = "public"
)

// Preview represents an ephemeral development runtime session for an app.
type Preview struct {
	bun.BaseModel `bun:"table:previews,alias:p"`

	ID                uuid.UUID  `bun:"id,pk,type:uuid"`
	AppID             uuid.UUID  `bun:"app_id,type:uuid"`
	SourceWorkspaceID uuid.UUID  `bun:"source_workspace_id,type:uuid"`
	DesiredRevisionID *uuid.UUID `bun:"desired_revision_id,type:uuid"`
	CurrentRevisionID *uuid.UUID `bun:"current_revision_id,type:uuid"`
	Status            string     `bun:"status"`
	URL               *string    `bun:"url"`
	LastErrorCode     *string    `bun:"last_error_code"`
	AccessPolicy      string     `bun:"access_policy"`
	SyncGeneration    int64      `bun:"sync_generation"`
	CreatedAt         time.Time  `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt         time.Time  `bun:"updated_at,nullzero,notnull,default:current_timestamp"`
	LastActivityAt    time.Time  `bun:"last_activity_at,nullzero,notnull,default:current_timestamp"`
	ExpiresAt         *time.Time `bun:"expires_at"`
}

// PreviewResponse is the public JSON representation.
type PreviewResponse struct {
	ID                string     `json:"id"`
	Object            string     `json:"object"`
	AppID             string     `json:"app_id"`
	SourceWorkspaceID string     `json:"source_workspace_id"`
	DesiredRevisionID *string    `json:"desired_revision_id,omitempty"`
	CurrentRevisionID *string    `json:"current_revision_id,omitempty"`
	Status            string     `json:"status"`
	URL               *string    `json:"url,omitempty"`
	LastErrorCode     *string    `json:"last_error_code,omitempty"`
	AccessPolicy      string     `json:"access_policy"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
	LastActivityAt    time.Time  `json:"last_activity_at"`
	ExpiresAt         *time.Time `json:"expires_at,omitempty"`
}

// ToResponse formats a Preview entity into its public API shape.
func (p *Preview) ToResponse() PreviewResponse {
	var desiredRev *string
	if p.DesiredRevisionID != nil {
		d := id.Format(id.PrefixRevision, *p.DesiredRevisionID)
		desiredRev = &d
	}

	var currentRev *string
	if p.CurrentRevisionID != nil {
		c := id.Format(id.PrefixRevision, *p.CurrentRevisionID)
		currentRev = &c
	}

	return PreviewResponse{
		ID:                id.Format(id.PrefixPreview, p.ID),
		Object:            "preview",
		AppID:             id.Format(id.PrefixApp, p.AppID),
		SourceWorkspaceID: id.Format(id.PrefixSource, p.SourceWorkspaceID),
		DesiredRevisionID: desiredRev,
		CurrentRevisionID: currentRev,
		Status:            p.Status,
		URL:               p.URL,
		LastErrorCode:     p.LastErrorCode,
		AccessPolicy:      p.AccessPolicy,
		CreatedAt:         p.CreatedAt,
		UpdatedAt:         p.UpdatedAt,
		LastActivityAt:    p.LastActivityAt,
		ExpiresAt:         p.ExpiresAt,
	}
}

// StartCommand parameters for preview.start
type StartCommand struct {
	AppID          uuid.UUID `json:"app_id"`
	RevisionID     uuid.UUID `json:"revision_id"`
	IdempotencyKey string    `json:"idempotency_key"`
}

// SetRevisionCommand parameters for preview.set_revision
type SetRevisionCommand struct {
	PreviewID      uuid.UUID `json:"preview_id"`
	RevisionID     uuid.UUID `json:"revision_id"`
	IdempotencyKey string    `json:"idempotency_key"`
}

// ResetCommand parameters for preview.reset
type ResetCommand struct {
	PreviewID      uuid.UUID `json:"preview_id"`
	IdempotencyKey string    `json:"idempotency_key"`
}

// RestartCommand parameters for preview.restart
type RestartCommand struct {
	PreviewID      uuid.UUID `json:"preview_id"`
	IdempotencyKey string    `json:"idempotency_key"`
}

// StopCommand parameters for preview.stop
type StopCommand struct {
	PreviewID      uuid.UUID `json:"preview_id"`
	IdempotencyKey string    `json:"idempotency_key"`
}
