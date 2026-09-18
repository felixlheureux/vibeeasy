package apps

import (
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// App represents an application entity in the control plane.
type App struct {
	bun.BaseModel `bun:"table:apps,alias:a"`

	ID          uuid.UUID `bun:"id,pk,type:uuid"`
	WorkspaceID uuid.UUID `bun:"workspace_id,type:uuid"`
	Name        string    `bun:"name"`
	Slug        string    `bun:"slug"`
	CreatedAt   time.Time `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt   time.Time `bun:"updated_at,nullzero,notnull,default:current_timestamp"`
}

// AppResponse is the public Stripe-like JSON representation.
type AppResponse struct {
	ID                 string               `json:"id"`
	Object             string               `json:"object"`
	WorkspaceID        string               `json:"workspace_id"`
	Name               string               `json:"name"`
	Slug               string               `json:"slug"`
	CreatedAt          time.Time            `json:"created_at"`
	UpdatedAt          time.Time            `json:"updated_at"`
	DefaultEnvironment *EnvironmentResponse `json:"default_environment,omitempty"`
}

// ToResponse formats an App entity into its public API shape.
func (a *App) ToResponse() AppResponse {
	return AppResponse{
		ID:          id.Format(id.PrefixApp, a.ID),
		Object:      "app",
		WorkspaceID: id.Format(id.PrefixWorkspace, a.WorkspaceID),
		Name:        a.Name,
		Slug:        a.Slug,
		CreatedAt:   a.CreatedAt,
		UpdatedAt:   a.UpdatedAt,
	}
}

// Environment represents an app environment (e.g. sandbox or production).
type Environment struct {
	bun.BaseModel `bun:"table:environments,alias:e"`

	ID                uuid.UUID  `bun:"id,pk,type:uuid"`
	AppID             uuid.UUID  `bun:"app_id,type:uuid"`
	Name              string     `bun:"name"`
	IsBusy            bool       `bun:"is_busy"`
	ActiveOperationID *uuid.UUID `bun:"active_operation_id,type:uuid"`
	CreatedAt         time.Time  `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt         time.Time  `bun:"updated_at,nullzero,notnull,default:current_timestamp"`
}

// EnvironmentResponse is the public Stripe-like JSON representation.
type EnvironmentResponse struct {
	ID                string     `json:"id"`
	Object            string     `json:"object"`
	AppID             string     `json:"app_id"`
	Name              string     `json:"name"`
	IsBusy            bool       `json:"is_busy"`
	ActiveOperationID *string    `json:"active_operation_id"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// ToResponse formats an Environment entity into its public API shape.
func (e *Environment) ToResponse() EnvironmentResponse {
	var opIDStr *string
	if e.ActiveOperationID != nil {
		s := id.Format(id.PrefixOperation, *e.ActiveOperationID)
		opIDStr = &s
	}

	return EnvironmentResponse{
		ID:                id.Format(id.PrefixEnvironment, e.ID),
		Object:            "environment",
		AppID:             id.Format(id.PrefixApp, e.AppID),
		Name:              e.Name,
		IsBusy:            e.IsBusy,
		ActiveOperationID: opIDStr,
		CreatedAt:         e.CreatedAt,
		UpdatedAt:         e.UpdatedAt,
	}
}
