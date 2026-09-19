package cloudflare

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/previews"
)

// NormalizeBridgeError converts an HTTP response or transport error from the Sandbox Bridge
// into a domain error or normalized ProviderError.
func NormalizeBridgeError(statusCode int, errResp *BridgeErrorResponse, rawErr error) error {
	if rawErr != nil {
		return &ProviderError{
			Kind:    "bridge_network_error",
			Outcome: OutcomeNeedsReconcile,
			Err:     rawErr,
		}
	}

	code := ""
	msg := ""
	if errResp != nil {
		code = errResp.Code
		msg = errResp.Message
	}

	switch statusCode {
	case http.StatusConflict:
		if code == "PREVIEW_STALE_GENERATION" || code == "stale_generation" {
			return previews.ErrStaleGeneration
		}
		if code == "PREVIEW_GENERATION_CONFLICT" || code == "generation_conflict" {
			return previews.ErrGenerationConflict
		}
		return &ProviderError{
			Kind:    "generation_conflict",
			Outcome: OutcomeTerminal,
			Err:     apperror.New(apperror.CodePreviewConflict, msg),
		}

	case http.StatusUnauthorized, http.StatusForbidden:
		return &ProviderError{
			Kind:    "unauthorized",
			Outcome: OutcomeTerminal,
			Err:     apperror.New(apperror.CodeUnauthorized, "invalid bridge authentication credentials"),
		}

	case http.StatusNotFound:
		return &ProviderError{
			Kind:    "not_found",
			Outcome: OutcomeTerminal,
			Err:     apperror.NotFound("preview", msg),
		}

	case http.StatusBadRequest, http.StatusUnprocessableEntity:
		return &ProviderError{
			Kind:    "bad_request",
			Outcome: OutcomeTerminal,
			Err:     apperror.New(apperror.CodeValidationFailed, msg),
		}

	case http.StatusInternalServerError, http.StatusBadGateway, http.StatusServiceUnavailable, http.StatusGatewayTimeout, http.StatusRequestTimeout:
		return &ProviderError{
			Kind:    "timeout",
			Outcome: OutcomeNeedsReconcile,
			Err:     errors.New("timeout communicating with sandbox bridge"),
		}

	default:
		return &ProviderError{
			Kind:    "bridge_error",
			Outcome: OutcomeTerminal,
			Err:     fmt.Errorf("bridge HTTP %d: %s", statusCode, msg),
		}
	}
}
