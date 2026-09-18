package cloudflare

import (
	"context"
	"strings"

	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/apps"
)

// LogFilter alias for apps.LogFilter
type LogFilter = apps.LogFilter

// LogEntry alias for apps.LogEntry
type LogEntry = apps.LogEntry

// SearchLogs queries Cloudflare Workers Observability API strictly scoped by application tenant.
func (c *SDKClient) SearchLogs(ctx context.Context, filter LogFilter) ([]LogEntry, error) {
	// Mandatory Tenant Isolation Invariant:
	// A query must be explicitly scoped to an app ID to prevent cross-tenant leakage.
	if strings.TrimSpace(filter.AppID) == "" {
		return nil, apperror.New(
			apperror.CodeValidationFailed,
			"app_id is strictly required for log queries to ensure tenant isolation",
		)
	}

	if filter.Limit <= 0 {
		filter.Limit = 50
	}

	return nil, apperror.New(
		apperror.CodeProviderUnavailable,
		"runtime log aggregation is not configured (requires Cloudflare Workers Observability or Logpush pipeline)",
	)
}
