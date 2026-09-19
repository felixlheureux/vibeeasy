package cloudflare

import (
	"errors"
	"fmt"
	"net/http"

	cf "github.com/cloudflare/cloudflare-go/v4"
	"github.com/vibeeasy/platform/internal/apperror"
)

// ProviderOutcome defines the operational retry classification for mutations.
type ProviderOutcome string

const (
	OutcomeSafeToRetry    ProviderOutcome = "safe_to_retry"
	OutcomeNeedsReconcile ProviderOutcome = "needs_reconciliation"
	OutcomeTerminal       ProviderOutcome = "terminal"
)

// ProviderError captures normalized Cloudflare error semantics.
type ProviderError struct {
	Kind    string
	Outcome ProviderOutcome
	Err     error
}

func (e *ProviderError) Error() string {
	return fmt.Sprintf("cloudflare %s (%s): %v", e.Kind, e.Outcome, e.Err)
}

func (e *ProviderError) Unwrap() error {
	return e.Err
}

// NormalizeError converts Cloudflare API errors into platform errors with retry classification.
func NormalizeError(err error, isMutation bool) error {
	if err == nil {
		return nil
	}

	var apierr *cf.Error
	if errors.As(err, &apierr) {
		statusCode := apierr.StatusCode

		switch statusCode {
		case http.StatusTooManyRequests:
			return &ProviderError{
				Kind:    "rate_limited",
				Outcome: OutcomeSafeToRetry,
				Err: apperror.Wrap(
					apperror.CodeProviderRateLimited,
					"Cloudflare API rate limit exceeded",
					err,
				).WithRetryable(true),
			}
		case http.StatusBadGateway, http.StatusServiceUnavailable, http.StatusGatewayTimeout:
			outcome := OutcomeSafeToRetry
			if isMutation && statusCode == http.StatusGatewayTimeout {
				outcome = OutcomeNeedsReconcile
			}
			return &ProviderError{
				Kind:    "unavailable",
				Outcome: outcome,
				Err: apperror.Wrap(
					apperror.CodeProviderUnavailable,
					"Cloudflare service temporarily unavailable",
					err,
				).WithRetryable(true),
			}
		case http.StatusBadRequest, http.StatusUnprocessableEntity:
			return &ProviderError{
				Kind:    "invalid_request",
				Outcome: OutcomeTerminal,
				Err: apperror.Wrap(
					apperror.CodeDeploymentFailed,
					fmt.Sprintf("Cloudflare rejected deployment request: %s", safeErrorMessage(apierr)),
					err,
				).WithRetryable(false),
			}
		case http.StatusNotFound:
			return &ProviderError{
				Kind:    "not_found",
				Outcome: OutcomeTerminal,
				Err: apperror.Wrap(
					apperror.CodeAppNotFound,
					"Cloudflare resource not found",
					err,
				),
			}
		default:
			return &ProviderError{
				Kind:    "unknown_api_error",
				Outcome: OutcomeNeedsReconcile,
				Err: apperror.Wrap(
					apperror.CodeInternal,
					"unexpected Cloudflare API error",
					err,
				),
			}
		}
	}

	// Technical or network errors
	return &ProviderError{
		Kind:    "network_error",
		Outcome: OutcomeNeedsReconcile,
		Err:     fmt.Errorf("cloudflare communication failure: %w", err),
	}
}

func safeErrorMessage(apierr *cf.Error) string {
	if apierr == nil {
		return ""
	}
	if len(apierr.Errors) > 0 && apierr.Errors[0].Message != "" {
		return apierr.Errors[0].Message
	}
	if apierr.Request != nil && apierr.Response != nil {
		return apierr.Error()
	}
	return fmt.Sprintf("HTTP %d", apierr.StatusCode)
}

// Retry semantics are exposed without making workflows depend on provider types.
func (e *ProviderError) NeedsReconciliation() bool { return e.Outcome == OutcomeNeedsReconcile }
func (e *ProviderError) SafeToRetry() bool         { return e.Outcome == OutcomeSafeToRetry }
