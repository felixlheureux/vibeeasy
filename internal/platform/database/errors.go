package database

import (
	"database/sql"
	"errors"
	"strings"

	"github.com/vibeeasy/platform/internal/apperror"
)

// Normalize inspects errors and maps known PostgreSQL constraint violations
// and driver errors to typed *apperror.Error values, preventing internal technical
// SQL details from leaking to callers.
func Normalize(err error) error {
	if err == nil {
		return nil
	}

	// If already an application error, preserve it
	var appErr *apperror.Error
	if errors.As(err, &appErr) {
		return appErr
	}

	// Check sql.ErrNoRows
	if errors.Is(err, sql.ErrNoRows) {
		return apperror.NotFound("resource", "")
	}

	// Check for PostgreSQL errors (e.g. pgdriver.Error)
	type fieldError interface {
		Field(k byte) string
	}
	var fErr fieldError
	if errors.As(err, &fErr) {
		code := fErr.Field('C')
		constraint := fErr.Field('n')

		switch code {
		case "23505": // unique_violation
			switch constraint {
			case "uq_workspaces_slug":
				return apperror.New(apperror.CodeWorkspaceSlugAlreadyExists, "A workspace with this slug already exists.")
			case "uq_apps_workspace_slug":
				return apperror.New(apperror.CodeAppSlugAlreadyExists, "An app with this slug already exists in this workspace.")
			case "uq_environments_app_name":
				return apperror.New(apperror.CodeEnvironmentAlreadyExists, "An environment with this name already exists for this app.")
			case "uq_users_email":
				return apperror.Validation("A user with this email address already exists.", map[string]string{"email": "already registered"})
			default:
				return apperror.New(apperror.CodeIdempotencyConflict, "A resource with these unique attributes already exists.")
			}

		case "23503": // foreign_key_violation
			switch {
			case strings.Contains(constraint, "workspace_id"):
				return apperror.NotFound("workspace", "")
			case strings.Contains(constraint, "app_id"):
				return apperror.NotFound("app", "")
			case strings.Contains(constraint, "user_id"):
				return apperror.NotFound("user", "")
			default:
				return apperror.Validation("Referenced parent resource does not exist.", nil)
			}
		}
	}

	return apperror.Internal(err)
}
