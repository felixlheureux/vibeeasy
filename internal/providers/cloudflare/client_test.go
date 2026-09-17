package cloudflare

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	cf "github.com/cloudflare/cloudflare-go/v4"
	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
)

func TestCloudflare_D1MigrationLedger(t *testing.T) {
	ctx := context.Background()
	fake := NewFakeClient()

	appID := uuid.New()
	dbID, err := fake.EnsureDatabase(ctx, appID, "sandbox")
	if err != nil {
		t.Fatalf("ensure database: %v", err)
	}

	migrations := []Migration{
		{
			ID:     "0001_init",
			Path:   "migrations/0001_init.sql",
			SHA256: "hash_v1",
			SQL:    "CREATE TABLE users (id INT PRIMARY KEY);",
		},
	}

	// 1. First run: should apply migration and record in ledger
	err = fake.ApplyMigrations(ctx, dbID, "art_1", migrations)
	if err != nil {
		t.Fatalf("first migration apply failed: %v", err)
	}

	// Check that statement was executed and ledger has entry
	fake.mu.RLock()
	csum, ok := fake.ledgers[dbID]["0001_init"]
	fake.mu.RUnlock()
	if !ok || csum != "hash_v1" {
		t.Fatalf("expected ledger entry with hash_v1, got %s (exists=%v)", csum, ok)
	}

	// 2. Second run with identical checksum: should safely skip (idempotent no-op)
	err = fake.ApplyMigrations(ctx, dbID, "art_1", migrations)
	if err != nil {
		t.Fatalf("identical migration apply failed: %v", err)
	}

	// 3. Third run with modified checksum: destructive drift! Must fail with CodeMigrationFailed
	driftedMigrations := []Migration{
		{
			ID:     "0001_init",
			Path:   "migrations/0001_init.sql",
			SHA256: "hash_v2_drifted",
			SQL:    "CREATE TABLE users (id BIGINT PRIMARY KEY);",
		},
	}
	err = fake.ApplyMigrations(ctx, dbID, "art_2", driftedMigrations)
	if err == nil {
		t.Fatal("expected error for checksum drift, got nil")
	}

	var appErr *apperror.Error
	if !errors.As(err, &appErr) || appErr.Code != apperror.CodeMigrationFailed {
		t.Fatalf("expected CodeMigrationFailed, got %v", err)
	}
}

func TestCloudflare_ErrorClassification(t *testing.T) {
	t.Run("rate limit 429 maps to safe_to_retry and Retryable: true", func(t *testing.T) {
		rawErr := &cf.Error{
			StatusCode: http.StatusTooManyRequests,
		}

		normalized := NormalizeError(rawErr, true)
		var pErr *ProviderError
		if !errors.As(normalized, &pErr) {
			t.Fatalf("expected ProviderError, got %v", normalized)
		}

		if pErr.Outcome != OutcomeSafeToRetry {
			t.Fatalf("expected OutcomeSafeToRetry, got %s", pErr.Outcome)
		}

		var appErr *apperror.Error
		if !errors.As(pErr.Err, &appErr) || !appErr.Retryable || appErr.Code != apperror.CodeProviderRateLimited {
			t.Fatalf("expected retryable CodeProviderRateLimited, got %v", pErr.Err)
		}
	})

	t.Run("syntax/bad request 400 maps to terminal and Retryable: false", func(t *testing.T) {
		rawErr := &cf.Error{
			StatusCode: http.StatusBadRequest,
		}

		normalized := NormalizeError(rawErr, true)
		var pErr *ProviderError
		if !errors.As(normalized, &pErr) {
			t.Fatalf("expected ProviderError, got %v", normalized)
		}

		if pErr.Outcome != OutcomeTerminal {
			t.Fatalf("expected OutcomeTerminal, got %s", pErr.Outcome)
		}

		var appErr *apperror.Error
		if !errors.As(pErr.Err, &appErr) || appErr.Retryable || appErr.Code != apperror.CodeDeploymentFailed {
			t.Fatalf("expected non-retryable CodeDeploymentFailed, got %v", pErr.Err)
		}
	})

	t.Run("gateway timeout on mutation maps to needs_reconciliation", func(t *testing.T) {
		rawErr := &cf.Error{
			StatusCode: http.StatusGatewayTimeout,
		}

		normalized := NormalizeError(rawErr, true)
		var pErr *ProviderError
		if !errors.As(normalized, &pErr) {
			t.Fatalf("expected ProviderError, got %v", normalized)
		}

		if pErr.Outcome != OutcomeNeedsReconcile {
			t.Fatalf("expected OutcomeNeedsReconcile for mutation timeout, got %s", pErr.Outcome)
		}
	})
}

func TestCloudflare_ObservabilityTenantIsolation(t *testing.T) {
	ctx := context.Background()
	fake := NewFakeClient()

	appA := "app_tenant_a"
	appB := "app_tenant_b"

	fake.AddLog(LogEntry{
		Timestamp: time.Now().UTC(),
		AppID:     appA,
		EnvName:   "sandbox",
		Level:     "info",
		Message:   "tenant A secret operation",
	})
	fake.AddLog(LogEntry{
		Timestamp: time.Now().UTC(),
		AppID:     appB,
		EnvName:   "sandbox",
		Level:     "info",
		Message:   "tenant B regular event",
	})

	// 1. Query for Tenant B must never see Tenant A's logs
	logsB, err := fake.SearchLogs(ctx, LogFilter{
		AppID: appB,
	})
	if err != nil {
		t.Fatalf("search logs for tenant B: %v", err)
	}

	if len(logsB) != 1 {
		t.Fatalf("expected 1 log entry, got %d", len(logsB))
	}
	if logsB[0].AppID != appB || logsB[0].Message != "tenant B regular event" {
		t.Fatalf("unexpected log entry leaked: %+v", logsB[0])
	}

	// 2. Query without AppID must be rejected
	_, err = fake.SearchLogs(ctx, LogFilter{})
	if err == nil {
		t.Fatal("expected error when app_id is missing, got nil")
	}

	var appErr *apperror.Error
	if !errors.As(err, &appErr) || appErr.Code != apperror.CodeValidationFailed {
		t.Fatalf("expected CodeValidationFailed, got %v", err)
	}
}
