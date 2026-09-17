package cloudflare

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
)

// FakeClient provides an in-memory, deterministic simulation of Cloudflare APIs.
type FakeClient struct {
	mu          sync.RWMutex
	databases   map[string]string            // dbName -> databaseUUID
	sqlHistory  map[string][]string          // databaseUUID -> executed SQL statements
	ledgers     map[string]map[string]string // databaseUUID -> (migration_id -> checksum)
	deployments map[string]DeployWorkerRequest
	logs        map[string][]LogEntry // appID -> logs

	// Injected errors for testing failure handling
	InjectEnsureDatabaseError error
	InjectExecuteSQLError     error
	InjectDeployError         error
}

// NewFakeClient creates an initialized in-memory FakeClient.
func NewFakeClient() *FakeClient {
	return &FakeClient{
		databases:   make(map[string]string),
		sqlHistory:  make(map[string][]string),
		ledgers:     make(map[string]map[string]string),
		deployments: make(map[string]DeployWorkerRequest),
		logs:        make(map[string][]LogEntry),
	}
}

// EnsureDatabase simulates D1 database provisioning.
func (f *FakeClient) EnsureDatabase(ctx context.Context, appID uuid.UUID, envName string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.InjectEnsureDatabaseError != nil {
		return "", f.InjectEnsureDatabaseError
	}

	dbName := fmt.Sprintf("d1_vibeeasy_%s_%s", appID.String()[:8], envName)
	if id, exists := f.databases[dbName]; exists {
		return id, nil
	}

	dbID := uuid.New().String()
	f.databases[dbName] = dbID
	f.ledgers[dbID] = make(map[string]string)
	return dbID, nil
}

// GetLedger returns a copy of the migration ledger for the given database ID.
func (f *FakeClient) GetLedger(databaseID string) map[string]string {
	f.mu.RLock()
	defer f.mu.RUnlock()

	copyLedger := make(map[string]string)
	if l, exists := f.ledgers[databaseID]; exists {
		for k, v := range l {
			copyLedger[k] = v
		}
	}
	return copyLedger
}

// GetSQLHistory returns a copy of the executed SQL statements for the given database ID.
func (f *FakeClient) GetSQLHistory(databaseID string) []string {
	f.mu.RLock()
	defer f.mu.RUnlock()

	history, exists := f.sqlHistory[databaseID]
	if !exists {
		return nil
	}
	return append([]string(nil), history...)
}

// ExecuteSQL records SQL execution and tracks ledger writes.
func (f *FakeClient) ExecuteSQL(ctx context.Context, databaseID string, statements []string) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.InjectExecuteSQLError != nil {
		return f.InjectExecuteSQLError
	}

	f.sqlHistory[databaseID] = append(f.sqlHistory[databaseID], statements...)

	// Simulate ledger tracking for INSERT INTO _vibeeasy_migrations
	if _, ok := f.ledgers[databaseID]; !ok {
		f.ledgers[databaseID] = make(map[string]string)
	}

	for _, stmt := range statements {
		if strings.Contains(stmt, "INSERT INTO _vibeeasy_migrations") {
			// Extract migration_id and checksum
			// e.g. VALUES ('0001_init', 'abc123hash', 'art_123', '2026-...')
			parts := strings.Split(stmt, "VALUES (")
			if len(parts) == 2 {
				valPart := strings.TrimSuffix(strings.TrimSpace(parts[1]), ");")
				valPart = strings.TrimSuffix(valPart, ")")
				vals := strings.Split(valPart, ",")
				if len(vals) >= 2 {
					migID := strings.Trim(strings.TrimSpace(vals[0]), "'")
					csum := strings.Trim(strings.TrimSpace(vals[1]), "'")
					f.ledgers[databaseID][migID] = csum
				}
			}
		}
	}

	return nil
}

// ApplyMigrations applies migrations using the in-memory ledger state.
func (f *FakeClient) ApplyMigrations(
	ctx context.Context,
	databaseID string,
	artifactID string,
	migrations []Migration,
) error {
	f.mu.Lock()
	ledger, exists := f.ledgers[databaseID]
	if !exists {
		ledger = make(map[string]string)
		f.ledgers[databaseID] = ledger
	}
	f.mu.Unlock()

	for _, mig := range migrations {
		f.mu.RLock()
		existingChecksum, alreadyApplied := ledger[mig.ID]
		f.mu.RUnlock()

		if alreadyApplied {
			if !strings.EqualFold(existingChecksum, mig.SHA256) {
				return apperror.New(
					apperror.CodeMigrationFailed,
					fmt.Sprintf("destructive drift detected for migration %q: ledger checksum %s does not match artifact checksum %s", mig.ID, existingChecksum, mig.SHA256),
				)
			}
			// Idempotent skip
			continue
		}

		// Execute migration
		if err := f.ExecuteSQL(ctx, databaseID, []string{mig.SQL}); err != nil {
			return apperror.Wrap(
				apperror.CodeMigrationFailed,
				fmt.Sprintf("failed to apply migration %q: %v", mig.ID, err),
				err,
			)
		}

		// Record in ledger
		recordSQL := fmt.Sprintf(
			"INSERT INTO _vibeeasy_migrations (migration_id, checksum, artifact_id, applied_at) VALUES ('%s', '%s', '%s', '%s');",
			escapeSQL(mig.ID),
			escapeSQL(mig.SHA256),
			escapeSQL(artifactID),
			time.Now().UTC().Format(time.RFC3339),
		)
		_ = f.ExecuteSQL(ctx, databaseID, []string{recordSQL})
	}

	return nil
}

// DeployWorker records a deployed script.
func (f *FakeClient) DeployWorker(ctx context.Context, req DeployWorkerRequest) (DeployWorkerResult, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.InjectDeployError != nil {
		return DeployWorkerResult{}, f.InjectDeployError
	}

	f.deployments[req.ScriptName] = req
	return DeployWorkerResult{
		DeploymentID: fmt.Sprintf("dep_%s_%d", req.ScriptName, time.Now().Unix()),
		AvailableAt:  time.Now().UTC(),
	}, nil
}

// AddLog appends a simulated log entry for testing.
func (f *FakeClient) AddLog(entry LogEntry) {
	f.mu.Lock()
	defer f.mu.Unlock()

	f.logs[entry.AppID] = append(f.logs[entry.AppID], entry)
}

// SearchLogs queries in-memory logs with strict app-level tenant isolation.
func (f *FakeClient) SearchLogs(ctx context.Context, filter LogFilter) ([]LogEntry, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	if strings.TrimSpace(filter.AppID) == "" {
		return nil, apperror.New(
			apperror.CodeValidationFailed,
			"app_id is strictly required for log queries to ensure tenant isolation",
		)
	}

	appLogs, exists := f.logs[filter.AppID]
	if !exists {
		return []LogEntry{}, nil
	}

	var results []LogEntry
	for _, l := range appLogs {
		if filter.Environment != "" && l.EnvName != filter.Environment {
			continue
		}
		if filter.Level != "" && !strings.EqualFold(l.Level, filter.Level) {
			continue
		}
		if filter.Query != "" && !strings.Contains(l.Message, filter.Query) {
			continue
		}
		results = append(results, l)
		if filter.Limit > 0 && len(results) >= filter.Limit {
			break
		}
	}

	return results, nil
}
