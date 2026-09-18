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
	mu             sync.RWMutex
	databases      map[string]string            // dbName -> databaseUUID
	sqlHistory     map[string][]string          // databaseUUID -> executed SQL statements
	ledgers        map[string]map[string]string // databaseUUID -> (migration_id -> checksum)
	ledgerOrder    map[string][]string          // databaseUUID -> []migration_id in applied order
	deployments    map[string]DeployWorkerRequest
	uploadedAssets map[string][]AssetFile
	logs           map[string][]LogEntry // appID -> logs

	// Injected errors for testing failure handling
	InjectEnsureDatabaseError error
	InjectExecuteSQLError     error
	InjectDeployError         error
}

// NewFakeClient creates an initialized in-memory FakeClient.
func NewFakeClient() *FakeClient {
	return &FakeClient{
		databases:      make(map[string]string),
		sqlHistory:     make(map[string][]string),
		ledgers:        make(map[string]map[string]string),
		ledgerOrder:    make(map[string][]string),
		deployments:    make(map[string]DeployWorkerRequest),
		uploadedAssets: make(map[string][]AssetFile),
		logs:           make(map[string][]LogEntry),
	}
}

// EnsureDatabase simulates D1 database provisioning.
func (f *FakeClient) EnsureDatabase(ctx context.Context, appID uuid.UUID, envName string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.InjectEnsureDatabaseError != nil {
		return "", f.InjectEnsureDatabaseError
	}

	dbName := DatabaseName(appID, envName)
	if id, exists := f.databases[dbName]; exists {
		return id, nil
	}

	dbID := uuid.New().String()
	f.databases[dbName] = dbID
	f.ledgers[dbID] = make(map[string]string)
	f.ledgerOrder[dbID] = nil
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
					f.ledgerOrder[databaseID] = append(f.ledgerOrder[databaseID], migID)
				}
			}
		}
	}

	return nil
}

// GetAppliedMigrations returns the in-memory migration ledger for databaseID.
func (f *FakeClient) GetAppliedMigrations(ctx context.Context, databaseID string) (map[string]string, []string, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	csums := make(map[string]string)
	if l, exists := f.ledgers[databaseID]; exists {
		for k, v := range l {
			csums[k] = v
		}
	}
	order := append([]string(nil), f.ledgerOrder[databaseID]...)
	return csums, order, nil
}

// ApplyMigrations applies migrations using the unified migration ledger runner.
func (f *FakeClient) ApplyMigrations(
	ctx context.Context,
	databaseID string,
	artifactID string,
	migrations []Migration,
) error {
	return RunMigrations(ctx, f, databaseID, artifactID, migrations)
}

// UploadAssets records uploaded static assets for testing.
func (f *FakeClient) UploadAssets(ctx context.Context, req UploadAssetsRequest) (UploadAssetsResult, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	if len(req.Assets) == 0 {
		return UploadAssetsResult{}, nil
	}

	f.uploadedAssets[req.ScriptName] = append([]AssetFile(nil), req.Assets...)
	jwt := fmt.Sprintf("jwt_fake_assets_%s_%d", req.ScriptName, len(req.Assets))

	return UploadAssetsResult{
		JWT:        jwt,
		AssetCount: len(req.Assets),
	}, nil
}

// GetUploadedAssets retrieves uploaded assets for a script name.
func (f *FakeClient) GetUploadedAssets(scriptName string) []AssetFile {
	f.mu.RLock()
	defer f.mu.RUnlock()

	assets, exists := f.uploadedAssets[scriptName]
	if !exists {
		return nil
	}
	return append([]AssetFile(nil), assets...)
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

// GetDeployment returns the recorded deployment request for a script name.
func (f *FakeClient) GetDeployment(scriptName string) (DeployWorkerRequest, bool) {
	f.mu.RLock()
	defer f.mu.RUnlock()
	req, ok := f.deployments[scriptName]
	return req, ok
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
