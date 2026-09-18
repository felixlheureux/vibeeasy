package identity

import (
	"github.com/vibeeasy/platform/internal/apperror"
)

// AuthorizeWorkspaceAccess enforces strict cross-tenant isolation.
// If the actor does not belong to the target workspace, it returns CodeWorkspaceNotFound
// rather than CodeForbidden to prevent leaking resource existence.
func AuthorizeWorkspaceAccess(actor Actor, targetWorkspaceID string) error {
	if actor.IsSystem() {
		return nil
	}

	if actor.WorkspaceID == "" || actor.WorkspaceID != targetWorkspaceID {
		return apperror.NotFound("workspace", targetWorkspaceID)
	}

	return nil
}

// AuthorizeResourceAccess enforces tenant isolation when accessing a child resource (e.g. app, deployment).
// If unauthorized, it returns a NotFound error for the requested child resource rather than leaking
// the owning workspace ID.
func AuthorizeResourceAccess(actor Actor, resourceWorkspaceID string, resourceType string, resourceID string) error {
	if actor.IsSystem() {
		return nil
	}

	if actor.WorkspaceID == "" || actor.WorkspaceID != resourceWorkspaceID {
		return apperror.NotFound(resourceType, resourceID)
	}

	return nil
}

// AuthorizeAdmin verifies that the actor has administrative privileges in their workspace.
func AuthorizeAdmin(actor Actor) error {
	if actor.IsSystem() {
		return nil
	}

	if !actor.IsAdmin() {
		return apperror.New(apperror.CodeForbidden, "administrative privileges required")
	}

	return nil
}

// AuthorizeUserMatch verifies that an actor is operating on their own account or is an admin.
func AuthorizeUserMatch(actor Actor, targetUserID string) error {
	if actor.IsSystem() || actor.IsAdmin() {
		return nil
	}

	if actor.ID != targetUserID {
		return apperror.New(apperror.CodeForbidden, "permission denied: cannot access or modify another user")
	}

	return nil
}
