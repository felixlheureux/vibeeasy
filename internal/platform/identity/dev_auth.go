package identity

import (
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Standard development tokens
const (
	DevAdminToken = "dev-admin-token"
	DevAgentToken = "dev-agent-token"
)

// Standard development entity identifiers
var (
	DevAdminUUID     = uuid.MustParse("01a0acd3-131a-7a0e-8a6b-f08a5b739d80")
	DevAgentUUID     = uuid.MustParse("01a0acd3-131a-7a0e-8a6b-f08a5b739d81")
	DevWorkspaceUUID = uuid.MustParse("01a0acd3-1311-7b5e-8c16-0dd0e0611861")

	DevAdminID     = id.Format(id.PrefixUser, DevAdminUUID)
	DevAgentID     = id.Format(id.PrefixAgent, DevAgentUUID)
	DevWorkspaceID = id.Format(id.PrefixWorkspace, DevWorkspaceUUID)
)

// DefaultAllowedOrigins returns standard development origins allowed for browser requests.
func DefaultAllowedOrigins() []string {
	return []string{
		"http://localhost:5173",
		"http://127.0.0.1:5173",
		"http://localhost:8080",
		"http://127.0.0.1:8080",
	}
}

// ResolveBearerToken extracts and maps an authorization header to an Actor.
func ResolveBearerToken(authHeader string, isDev bool) (Actor, error) {
	if strings.TrimSpace(authHeader) == "" {
		return Actor{}, apperror.New(apperror.CodeUnauthorized, "missing Authorization header")
	}

	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return Actor{}, apperror.New(apperror.CodeUnauthorized, "invalid Authorization header format, expected 'Bearer <token>'")
	}

	token := strings.TrimSpace(parts[1])

	if isDev {
		switch token {
		case DevAdminToken:
			return Actor{
				ID:          DevAdminID,
				Type:        ActorTypeHuman,
				WorkspaceID: DevWorkspaceID,
				Email:       "dev@vibeeasy.local",
				Role:        "admin",
			}, nil

		case DevAgentToken:
			return Actor{
				ID:          DevAgentID,
				Type:        ActorTypeAgent,
				WorkspaceID: DevWorkspaceID,
				Email:       "agent@vibeeasy.local",
				Role:        "admin",
			}, nil

		default:
			if strings.HasPrefix(token, "test-actor:") {
				tokParts := strings.Split(token, ":")
				if len(tokParts) >= 4 {
					return Actor{
						WorkspaceID: tokParts[1],
						ID:          tokParts[2],
						Role:        tokParts[3],
						Type:        ActorTypeHuman,
						Email:       fmt.Sprintf("%s@vibeeasy.test", tokParts[2]),
					}, nil
				}
			}
			return Actor{}, apperror.New(apperror.CodeUnauthorized, "invalid bearer token")
		}
	}

	return Actor{}, apperror.New(apperror.CodeUnauthorized, "token verification not configured for non-dev environment")
}

// ValidateOrigin checks browser Origin headers against an allowlist to prevent local browser CSRF.
// Non-browser requests without an Origin header are permitted.
func ValidateOrigin(origin string, allowedOrigins []string) error {
	origin = strings.TrimSpace(origin)
	if origin == "" {
		// Non-browser client (curl, SDK, CLI, agent)
		return nil
	}

	for _, allowed := range allowedOrigins {
		if strings.EqualFold(origin, strings.TrimSpace(allowed)) {
			return nil
		}
	}

	return apperror.New(apperror.CodeForbidden, fmt.Sprintf("origin '%s' is not allowed", origin))
}

// TestToken formats an actor into a development test token recognized by ResolveBearerToken.
func TestToken(actor Actor) string {
	role := actor.Role
	if role == "" {
		role = "member"
	}
	return fmt.Sprintf("test-actor:%s:%s:%s", actor.WorkspaceID, actor.ID, role)
}
