package identity

// ActorType represents the class of principal executing an operation.
type ActorType string

const (
	ActorTypeHuman  ActorType = "human"
	ActorTypeAgent  ActorType = "agent"
	ActorTypeSystem ActorType = "system"
)

// Actor represents the authenticated principal, their active workspace context,
// and their role within that workspace.
type Actor struct {
	ID          string    `json:"id"`           // usr_..., agt_..., or sys_...
	Type        ActorType `json:"type"`
	WorkspaceID string    `json:"workspace_id"` // wsp_...
	Email       string    `json:"email,omitempty"`
	Role        string    `json:"role"`         // admin, owner, member
}

// IsAdmin returns true if the actor has administrative privileges.
func (a Actor) IsAdmin() bool {
	return a.Role == "admin" || a.Role == "owner"
}

// IsAgent returns true if the actor is an autonomous AI agent.
func (a Actor) IsAgent() bool {
	return a.Type == ActorTypeAgent
}

// IsSystem returns true if the actor is the platform background runtime.
func (a Actor) IsSystem() bool {
	return a.Type == ActorTypeSystem
}

// NewSystemActor creates an authoritative system actor for internal background loops.
func NewSystemActor() Actor {
	return Actor{
		ID:          "sys_vibeeasy_runtime",
		Type:        ActorTypeSystem,
		WorkspaceID: "wsp_system",
		Role:        "owner",
	}
}
