package deployments

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/vibeeasy/platform/internal/apperror"
)

// Probe performs HTTP health checks against a deployed sandbox URL.
func Probe(ctx context.Context, targetURL string, httpClient *http.Client, maxAttempts int) error {
	timeout := 5 * time.Second
	if httpClient != nil && httpClient.Timeout > 0 {
		timeout = httpClient.Timeout
	}
	if httpClient == nil {
		httpClient = &http.Client{
			Timeout: timeout,
		}
	}

	if maxAttempts <= 0 {
		maxAttempts = 3
	}

	var lastErr error
	var lastStatus int

	for attempt := 1; attempt <= maxAttempts; attempt++ {
		attemptCtx, attemptCancel := context.WithTimeout(ctx, timeout)
		req, err := http.NewRequestWithContext(attemptCtx, http.MethodGet, targetURL, nil)
		if err != nil {
			attemptCancel()
			return apperror.New(apperror.CodeHealthCheckFailed, fmt.Sprintf("invalid health check URL %q: %v", targetURL, err))
		}
		req.Header.Set("User-Agent", "VibeEasy-HealthProbe/1.0")

		resp, err := httpClient.Do(req)
		attemptCancel()
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				return nil // Health check passed!
			}
			lastStatus = resp.StatusCode
			lastErr = fmt.Errorf("HTTP status %d", resp.StatusCode)
		} else {
			lastErr = err
		}

		if attempt < maxAttempts {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(200 * time.Millisecond):
			}
		}
	}

	if lastStatus != 0 {
		return apperror.New(
			apperror.CodeHealthCheckFailed,
			fmt.Sprintf("health check failed after %d attempts (last status: %d)", maxAttempts, lastStatus),
		)
	}

	return apperror.Wrap(
		apperror.CodeHealthCheckFailed,
		fmt.Sprintf("health check probe failed to connect after %d attempts", maxAttempts),
		lastErr,
	)
}
