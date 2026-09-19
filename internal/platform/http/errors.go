package http

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/apperror"
)

// Standard Stripe-like error envelope and payload.
type ErrorResponse struct {
	Error ErrorPayload `json:"error"`
}

type ErrorPayload struct {
	Type        string         `json:"type"`
	Code        string         `json:"code"`
	Message     string         `json:"message"`
	Param       *string        `json:"param"`
	RequestID   string         `json:"request_id"`
	Retryable   bool           `json:"retryable"`
	Details     map[string]any `json:"details,omitempty"`
	NextActions []string       `json:"next_actions,omitempty"`
}

// CentralizedHTTPErrorHandler formats all handler failures into Stripe-like JSON errors.
func CentralizedHTTPErrorHandler(c *echo.Context, err error) {
	if err == nil {
		return
	}

	reqID := c.Response().Header().Get("Request-Id")
	if reqID == "" {
		if v, ok := c.Get("request_id").(string); ok {
			reqID = v
		}
	}

	var appErr *apperror.Error
	if errors.As(err, &appErr) {
		status, errType, defaultNextActions := mapAppError(appErr.Code)
		nextActions := defaultNextActions
		if len(appErr.NextActions) > 0 {
			nextActions = appErr.NextActions
		}

		payload := ErrorResponse{
			Error: ErrorPayload{
				Type:        errType,
				Code:        string(appErr.Code),
				Message:     appErr.Message,
				RequestID:   reqID,
				Retryable:   appErr.Retryable,
				Details:     appErr.Details,
				NextActions: nextActions,
			},
		}

		if status >= 500 {
			slog.ErrorContext(c.Request().Context(), "Internal server error occurred",
				slog.String("request_id", reqID),
				slog.String("code", string(appErr.Code)),
				slog.Any("cause", appErr.Cause),
			)
		}

		_ = c.JSON(status, payload)
		return
	}

	// Handle Echo native HTTP error (e.g. 404 Route Not Found, 405 Method Not Allowed)
	var echoHTTPError *echo.HTTPError
	if errors.As(err, &echoHTTPError) {
		status := echoHTTPError.Code
		msg := "Resource not found"
		errType := "not_found_error"
		code := "NOT_FOUND"

		if status == http.StatusMethodNotAllowed {
			msg = "Method not allowed"
			errType = "invalid_request_error"
			code = "METHOD_NOT_ALLOWED"
		} else if status == http.StatusBadRequest {
			msg = "Bad request"
			errType = "invalid_request_error"
			code = string(apperror.CodeValidationFailed)
		} else if status >= 500 {
			msg = "An internal server error occurred."
			errType = "api_error"
			code = string(apperror.CodeInternal)
		}

		_ = c.JSON(status, ErrorResponse{
			Error: ErrorPayload{
				Type:      errType,
				Code:      code,
				Message:   msg,
				RequestID: reqID,
				Retryable: false,
			},
		})
		return
	}

	// Any unknown/untyped error is mapped to 500 INTERNAL and technical cause is shielded
	slog.ErrorContext(c.Request().Context(), "Unhandled internal error occurred",
		slog.String("request_id", reqID),
		slog.Any("cause", err),
	)

	_ = c.JSON(http.StatusInternalServerError, ErrorResponse{
		Error: ErrorPayload{
			Type:      "api_error",
			Code:      string(apperror.CodeInternal),
			Message:   "An internal server error occurred.",
			RequestID: reqID,
			Retryable: false,
		},
	})
}

// mapAppError maps application error codes to HTTP status, error category type, and next actions.
func mapAppError(code apperror.Code) (int, string, []string) {
	nextActions := apperror.NextActions(code)

	switch code {
	// 404 Not Found
	case apperror.CodeAppNotFound,
		apperror.CodeWorkspaceNotFound,
		apperror.CodeEnvironmentNotFound,
		apperror.CodeArtifactNotFound,
		apperror.CodeOperationNotFound,
		apperror.CodeDeploymentNotFound,
		apperror.CodeSecretNotFound,
		apperror.CodeDomainNotFound,
		apperror.CodeSourceWorkspaceNotFound,
		apperror.CodeSourceRevisionNotFound,
		apperror.CodePreviewNotFound:
		return http.StatusNotFound, "not_found_error", nextActions

	// 409 Conflict
	case apperror.CodeEnvironmentBusy,
		apperror.CodeDeploymentAlreadyActive,
		apperror.CodeIdempotencyConflict,
		apperror.CodeWorkspaceSlugAlreadyExists,
		apperror.CodeAppSlugAlreadyExists,
		apperror.CodeEnvironmentAlreadyExists,
		apperror.CodeSourceRevisionConflict,
		apperror.CodePreviewConflict:
		return http.StatusConflict, "conflict_error", nextActions

	// 422 Unprocessable Entity
	case apperror.CodeValidationFailed,
		apperror.CodeArtifactInvalid,
		apperror.CodeInvalidState,
		apperror.CodeInvalidID,
		apperror.CodeArtifactNotReady,
		apperror.CodeIdempotencyPayloadMismatch:
		return http.StatusUnprocessableEntity, "invalid_request_error", nextActions

	// 401 Unauthorized
	case apperror.CodeUnauthorized:
		return http.StatusUnauthorized, "authentication_error", nextActions

	// 403 Forbidden
	case apperror.CodeForbidden:
		return http.StatusForbidden, "authorization_error", nextActions

	// 429 Rate Limited
	case apperror.CodeProviderRateLimited:
		return http.StatusTooManyRequests, "rate_limit_error", nextActions

	// 503 Provider Unavailable
	case apperror.CodeProviderUnavailable:
		return http.StatusServiceUnavailable, "provider_error", nextActions

	// 500 / 502 Workflow / Migration failure
	case apperror.CodeMigrationFailed,
		apperror.CodeDeploymentFailed,
		apperror.CodeHealthCheckFailed:
		return http.StatusBadGateway, "provider_error", nextActions

	default:
		return http.StatusInternalServerError, "api_error", nextActions
	}
}
