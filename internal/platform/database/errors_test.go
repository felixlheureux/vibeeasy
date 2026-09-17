package database

import (
	"database/sql"
	"errors"
	"testing"

	"github.com/vibeeasy/platform/internal/apperror"
)

type mockPGError struct {
	code       string
	constraint string
	message    string
}

func (m *mockPGError) Error() string {
	return m.message
}

func (m *mockPGError) Field(k byte) string {
	switch k {
	case 'C':
		return m.code
	case 'n':
		return m.constraint
	case 'M':
		return m.message
	default:
		return ""
	}
}

func TestNormalize_Constraints(t *testing.T) {
	tests := []struct {
		name         string
		inputErr     error
		expectedCode apperror.Code
	}{
		{
			name: "workspace slug unique violation",
			inputErr: &mockPGError{
				code:       "23505",
				constraint: "uq_workspaces_slug",
				message:    "duplicate key value violates unique constraint uq_workspaces_slug",
			},
			expectedCode: apperror.CodeWorkspaceSlugAlreadyExists,
		},
		{
			name: "app workspace slug unique violation",
			inputErr: &mockPGError{
				code:       "23505",
				constraint: "uq_apps_workspace_slug",
				message:    "duplicate key value violates unique constraint uq_apps_workspace_slug",
			},
			expectedCode: apperror.CodeAppSlugAlreadyExists,
		},
		{
			name: "environment app name unique violation",
			inputErr: &mockPGError{
				code:       "23505",
				constraint: "uq_environments_app_name",
				message:    "duplicate key value violates unique constraint uq_environments_app_name",
			},
			expectedCode: apperror.CodeEnvironmentAlreadyExists,
		},
		{
			name: "user email unique violation",
			inputErr: &mockPGError{
				code:       "23505",
				constraint: "uq_users_email",
				message:    "duplicate key value violates unique constraint uq_users_email",
			},
			expectedCode: apperror.CodeValidationFailed,
		},
		{
			name: "foreign key violation missing workspace",
			inputErr: &mockPGError{
				code:       "23503",
				constraint: "apps_workspace_id_fkey",
				message:    "insert or update on table apps violates foreign key constraint apps_workspace_id_fkey",
			},
			expectedCode: apperror.CodeWorkspaceNotFound,
		},
		{
			name: "foreign key violation missing app",
			inputErr: &mockPGError{
				code:       "23503",
				constraint: "environments_app_id_fkey",
				message:    "insert or update on table environments violates foreign key constraint environments_app_id_fkey",
			},
			expectedCode: apperror.CodeAppNotFound,
		},
		{
			name:         "sql.ErrNoRows",
			inputErr:     sql.ErrNoRows,
			expectedCode: apperror.Code("RESOURCE_NOT_FOUND"),
		},
		{
			name:         "unknown database error",
			inputErr:     errors.New("connection reset by peer"),
			expectedCode: apperror.CodeInternal,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			normalized := Normalize(tt.inputErr)
			code := apperror.GetCode(normalized)
			if code != tt.expectedCode {
				t.Errorf("expected code %s, got %s (err: %v)", tt.expectedCode, code, normalized)
			}
		})
	}
}

func TestNormalize_PassThrough(t *testing.T) {
	if Normalize(nil) != nil {
		t.Error("expected nil for nil input")
	}

	orig := apperror.New(apperror.CodeForbidden, "access denied")
	if Normalize(orig) != orig {
		t.Error("expected *apperror.Error to pass through unchanged")
	}
}
