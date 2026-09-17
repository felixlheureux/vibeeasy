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
	if httpClient == nil {
		httpClient = &http.Client{
			Timeout: 5 * time.Second,
		}
	}

	if maxAttempts <= 0 {
		maxAttempts = 3
	}

	var lastErr error
	var lastStatus int

	for attempt := 1; attempt <= maxAttempts; attempt++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
		if err != nil {
			return apperror.New(apperror.CodeHealthCheckFailed, fmt.Sprintf("invalid health check URL %q: %v", targetURL, err))
		}
		req.Header.Set("User-Agent", "VibeEasy-HealthProbe/1.0")

		resp, err := httpClient.Do(req)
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
