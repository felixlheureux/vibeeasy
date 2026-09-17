package testapp

import (
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// DevAdminActor returns the canonical admin actor in the default development workspace.
func DevAdminActor() identity.Actor {
	return identity.Actor{
		ID:          identity.DevAdminID,
		Type:        identity.ActorTypeHuman,
		WorkspaceID: identity.DevWorkspaceID,
		Email:       "dev@vibeeasy.local",
		Role:        "admin",
	}
}

// DevAgentActor returns the canonical agent actor in the default development workspace.
func DevAgentActor() identity.Actor {
	return identity.Actor{
		ID:          identity.DevAgentID,
		Type:        identity.ActorTypeAgent,
		WorkspaceID: identity.DevWorkspaceID,
		Email:       "agent@vibeeasy.local",
		Role:        "admin",
	}
}

// NewWorkspaceActor creates a test actor bound to an arbitrary workspace with the specified role.
func NewWorkspaceActor(workspaceID, userID, role string) identity.Actor {
	return identity.Actor{
		ID:          userID,
		Type:        identity.ActorTypeHuman,
		WorkspaceID: workspaceID,
		Email:       userID + "@vibeeasy.test",
		Role:        role,
	}
}
