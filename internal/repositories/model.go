package repositories

import (
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

const (
	ProviderGitHub = "github"

	DefaultBranch     = "main"
	DevelopmentBranch = "vibeeasy/dev"
)

// Repository represents an application's managed Git repository.
type Repository struct {
	bun.BaseModel `bun:"table:repositories,alias:r"`

	ID                   uuid.UUID `bun:"id,pk,type:uuid"`
	AppID                uuid.UUID `bun:"app_id,type:uuid"`
	Provider             string    `bun:"provider"`
	ProviderRepositoryID string    `bun:"provider_repository_id"`
	DefaultBranch        string    `bun:"default_branch"`
	DevelopmentBranch    string    `bun:"development_branch"`
	CreatedAt            time.Time `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt            time.Time `bun:"updated_at,nullzero,notnull,default:current_timestamp"`
}

// PublicID returns the canonical prefixed ID (e.g. "repo_...").
func (r *Repository) PublicID() string {
	return id.Format(id.PrefixRepository, r.ID)
}

// RepositoryResponse is the public JSON representation.
type RepositoryResponse struct {
	ID                   string    `json:"id"`
	Object               string    `json:"object"`
	AppID                string    `json:"app_id"`
	Provider             string    `json:"provider"`
	ProviderRepositoryID string    `json:"provider_repository_id"`
	DefaultBranch        string    `json:"default_branch"`
	DevelopmentBranch    string    `json:"development_branch"`
	CreatedAt            time.Time `json:"created_at"`
	UpdatedAt            time.Time `json:"updated_at"`
}

// ToResponse formats a Repository entity into its public API shape.
func (r *Repository) ToResponse() RepositoryResponse {
	return RepositoryResponse{
		ID:                   r.PublicID(),
		Object:               "repository",
		AppID:                id.Format(id.PrefixApp, r.AppID),
		Provider:             r.Provider,
		ProviderRepositoryID: r.ProviderRepositoryID,
		DefaultBranch:        r.DefaultBranch,
		DevelopmentBranch:    r.DevelopmentBranch,
		CreatedAt:            r.CreatedAt,
		UpdatedAt:            r.UpdatedAt,
	}
}
