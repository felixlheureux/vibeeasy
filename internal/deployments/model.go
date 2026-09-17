package deployments

import (
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Deployment statuses
const (
	StatusPending    = "pending"
	StatusActive     = "active"
	StatusSuperseded = "superseded"
	StatusFailed     = "failed"
)

// Deployment represents an immutable deployment of an artifact to an environment.
type Deployment struct {
	bun.BaseModel `bun:"table:deployments,alias:dep"`

	ID            uuid.UUID  `bun:"id,pk,type:uuid"`
	WorkspaceID   uuid.UUID  `bun:"workspace_id,type:uuid"`
	AppID         uuid.UUID  `bun:"app_id,type:uuid"`
	EnvironmentID uuid.UUID  `bun:"environment_id,type:uuid"`
	ArtifactID    uuid.UUID  `bun:"artifact_id,type:uuid"`
	Status        string     `bun:"status"`
	URL           *string    `bun:"url"`
	CreatedAt     time.Time  `bun:"created_at"`
	DeployedAt    *time.Time `bun:"deployed_at"`
}

// PublicID returns the prefixed public identifier (e.g. "dep_01k...").
func (d *Deployment) PublicID() string {
	return id.Format(id.PrefixDeployment, d.ID)
}

// DeploymentResponse is the public Stripe-like JSON representation.
type DeploymentResponse struct {
	ID            string     `json:"id"`
	Object        string     `json:"object"`
	WorkspaceID   string     `json:"workspace_id"`
	AppID         string     `json:"app_id"`
	EnvironmentID string     `json:"environment_id"`
	ArtifactID    string     `json:"artifact_id"`
	Status        string     `json:"status"`
	URL           *string    `json:"url,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	DeployedAt    *time.Time `json:"deployed_at,omitempty"`
}

// ToResponse converts a Deployment entity into its public API shape.
func (d *Deployment) ToResponse() DeploymentResponse {
	return DeploymentResponse{
		ID:            d.PublicID(),
		Object:        "deployment",
		WorkspaceID:   id.Format(id.PrefixWorkspace, d.WorkspaceID),
		AppID:         id.Format(id.PrefixApp, d.AppID),
		EnvironmentID: id.Format(id.PrefixEnvironment, d.EnvironmentID),
		ArtifactID:    id.Format(id.PrefixArtifact, d.ArtifactID),
		Status:        d.Status,
		URL:           d.URL,
		CreatedAt:     d.CreatedAt,
		DeployedAt:    d.DeployedAt,
	}
}
