package apperror

import (
	"errors"
	"fmt"
)

// Error is the authoritative application error type across all domain services.
// It is transport-agnostic and separates client-safe semantics from internal technical causes.
type Error struct {
	Code        Code           `json:"code"`
	Message     string         `json:"message"`
	Cause       error          `json:"-"`
	Retryable   bool           `json:"retryable"`
	Details     map[string]any `json:"details,omitempty"`
	NextActions []string       `json:"next_actions,omitempty"`
}

// WithNextActions attaches recommended follow-up actions to this specific error.
func (e *Error) WithNextActions(actions ...string) *Error {
	e.NextActions = actions
	return e
}

// Error implements the standard error interface, returning client-safe message.
func (e *Error) Error() string {
	if e == nil {
		return ""
	}
	if e.Cause != nil {
		return fmt.Sprintf("%s: %s (%v)", e.Code, e.Message, e.Cause)
	}
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

// Unwrap returns the underlying technical cause for errors.Is / errors.As inspection.
func (e *Error) Unwrap() error {
	if e == nil {
		return nil
	}
	return e.Cause
}

// WithDetails attaches structured contextual details to the error.
func (e *Error) WithDetails(details map[string]any) *Error {
	e.Details = details
	return e
}

// WithCause attaches an underlying technical cause to the error.
func (e *Error) WithCause(cause error) *Error {
	e.Cause = cause
	return e
}

// WithRetryable sets the retryable flag.
func (e *Error) WithRetryable(retryable bool) *Error {
	e.Retryable = retryable
	return e
}

// New creates a new application error with code and message.
func New(code Code, message string) *Error {
	return &Error{
		Code:      code,
		Message:   message,
		Retryable: false,
	}
}

// Wrap creates an application error wrapping an underlying technical error.
func Wrap(code Code, message string, cause error) *Error {
	return &Error{
		Code:      code,
		Message:   message,
		Cause:     cause,
		Retryable: false,
	}
}

// NotFound creates a standard resource not found error.
func NotFound(resource string, id string) *Error {
	var code Code
	switch resource {
	case "app":
		code = CodeAppNotFound
	case "workspace":
		code = CodeWorkspaceNotFound
	case "environment":
		code = CodeEnvironmentNotFound
	case "artifact":
		code = CodeArtifactNotFound
	case "operation":
		code = CodeOperationNotFound
	case "deployment":
		code = CodeDeploymentNotFound
	case "secret":
		code = CodeSecretNotFound
	case "domain":
		code = CodeDomainNotFound
	case "source_workspace":
		code = CodeSourceWorkspaceNotFound
	case "source_revision":
		code = CodeSourceRevisionNotFound
	case "preview":
		code = CodePreviewNotFound
	default:
		code = Code("RESOURCE_NOT_FOUND")
	}

	msg := fmt.Sprintf("%s '%s' not found", resource, id)
	return &Error{
		Code:      code,
		Message:   msg,
		Retryable: false,
		Details: map[string]any{
			"resource": resource,
			"id":       id,
		},
	}
}

// NextActions returns canonical recommended machine-operable follow-up actions for a given error code.
func NextActions(code Code) []string {
	switch code {
	case CodeEnvironmentBusy:
		return []string{"operations.get"}
	case CodeDeploymentAlreadyActive:
		return []string{"deployments.get"}
	case CodeArtifactNotReady:
		return []string{"artifacts.get"}
	case CodeMigrationFailed, CodeDeploymentFailed, CodeHealthCheckFailed:
		return []string{"operations.get"}
	case CodeSourceRevisionConflict:
		return []string{"source.history", "source.read", "source.diff"}
	case CodeSourceWorkspaceNotFound, CodeSourceRevisionNotFound:
		return []string{"source.history"}
	case CodePreviewNotFound:
		return []string{"preview.start"}
	case CodePreviewConflict:
		return []string{"preview.inspect", "preview.set_revision"}
	default:
		return nil
	}
}

// Validation creates a validation failure error with invalid fields mapping.
func Validation(message string, fields map[string]string) *Error {
	details := map[string]any{}
	if len(fields) > 0 {
		details["fields"] = fields
	}
	return &Error{
		Code:      CodeValidationFailed,
		Message:   message,
		Retryable: false,
		Details:   details,
	}
}

// InvalidID creates an INVALID_ID error.
func InvalidID(message string) *Error {
	return &Error{
		Code:      CodeInvalidID,
		Message:   message,
		Retryable: false,
	}
}

// Internal wraps an unexpected technical failure as an internal error.
func Internal(cause error) *Error {
	return &Error{
		Code:      CodeInternal,
		Message:   "An internal server error occurred.",
		Cause:     cause,
		Retryable: false,
	}
}

// Configuration creates a configuration error indicating a missing or misconfigured platform prerequisite.
func Configuration(message string) *Error {
	return &Error{
		Code:      CodeConfigurationError,
		Message:   message,
		Retryable: false,
	}
}

// GetCode extracts the platform Code from an error if it is an *Error, or returns CodeInternal.
func GetCode(err error) Code {
	if err == nil {
		return ""
	}
	var appErr *Error
	if errors.As(err, &appErr) {
		return appErr.Code
	}
	return CodeInternal
}

// IsRetryable determines whether an error indicates a safe-to-retry operation.
func IsRetryable(err error) bool {
	if err == nil {
		return false
	}
	var appErr *Error
	if errors.As(err, &appErr) {
		return appErr.Retryable
	}
	return false
}
