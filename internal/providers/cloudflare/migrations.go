package cloudflare

import (
	"context"
	"fmt"
	"strings"
	"time"

	cf "github.com/cloudflare/cloudflare-go/v4"
	"github.com/cloudflare/cloudflare-go/v4/d1"
	"github.com/vibeeasy/platform/internal/apperror"
)

const migrationLedgerTableSQL = `
CREATE TABLE IF NOT EXISTS _vibeeasy_migrations (
    migration_id TEXT PRIMARY KEY,
    checksum TEXT NOT NULL,
    artifact_id TEXT NOT NULL,
    applied_at TEXT NOT NULL
);
`

// AppliedMigration represents a record from customer D1 _vibeeasy_migrations.
type AppliedMigration struct {
	MigrationID string `json:"migration_id"`
	Checksum    string `json:"checksum"`
	ArtifactID  string `json:"artifact_id"`
	AppliedAt   string `json:"applied_at"`
}

// EnsureLedgerTable ensures the _vibeeasy_migrations tracking table exists in the target D1 database.
func EnsureLedgerTable(ctx context.Context, client Client, databaseID string) error {
	return client.ExecuteSQL(ctx, databaseID, []string{migrationLedgerTableSQL})
}

// RunMigrations applies pending migrations to a D1 database using VibeEasy's authoritative ledger.
func RunMigrations(
	ctx context.Context,
	client Client,
	databaseID string,
	artifactID string,
	migrations []Migration,
) error {
	// 1. Ensure ledger table exists
	if err := EnsureLedgerTable(ctx, client, databaseID); err != nil {
		return fmt.Errorf("ensure migration ledger table: %w", err)
	}

	// 2. Fetch already applied migrations
	appliedMap, err := getAppliedMigrations(ctx, client, databaseID)
	if err != nil {
		return fmt.Errorf("read migration ledger: %w", err)
	}

	// 3. Process migrations in sequence
	for _, mig := range migrations {
		existingChecksum, alreadyApplied := appliedMap[mig.ID]
		if alreadyApplied {
			if !strings.EqualFold(existingChecksum, mig.SHA256) {
				return apperror.New(
					apperror.CodeMigrationFailed,
					fmt.Sprintf("destructive drift detected for migration %q: ledger checksum %s does not match artifact checksum %s", mig.ID, existingChecksum, mig.SHA256),
				)
			}
			// Safe idempotent no-op: already applied with matching checksum
			continue
		}

		// Execute new migration SQL
		if err := client.ExecuteSQL(ctx, databaseID, []string{mig.SQL}); err != nil {
			return apperror.Wrap(
				apperror.CodeMigrationFailed,
				fmt.Sprintf("failed to apply migration %q: %v", mig.ID, err),
				err,
			)
		}

		// Insert ledger record
		now := time.Now().UTC().Format(time.RFC3339)
		recordSQL := fmt.Sprintf(
			"INSERT INTO _vibeeasy_migrations (migration_id, checksum, artifact_id, applied_at) VALUES ('%s', '%s', '%s', '%s');",
			escapeSQL(mig.ID),
			escapeSQL(mig.SHA256),
			escapeSQL(artifactID),
			now,
		)
		if err := client.ExecuteSQL(ctx, databaseID, []string{recordSQL}); err != nil {
			return fmt.Errorf("record migration %q in ledger: %w", mig.ID, err)
		}

		appliedMap[mig.ID] = mig.SHA256
	}

	return nil
}

// ApplyMigrations executes RunMigrations using SDKClient.
func (c *SDKClient) ApplyMigrations(
	ctx context.Context,
	databaseID string,
	artifactID string,
	migrations []Migration,
) error {
	return RunMigrations(ctx, c, databaseID, artifactID, migrations)
}

func getAppliedMigrations(ctx context.Context, client Client, databaseID string) (map[string]string, error) {
	sdkClient, ok := client.(*SDKClient)
	if !ok {
		// If using fake client or mock, it provides its own method
		return nil, nil
	}

	query := "SELECT migration_id, checksum FROM _vibeeasy_migrations;"
	res, err := sdkClient.client.D1.Database.Query(ctx, databaseID, d1.DatabaseQueryParams{
		AccountID: cf.F(sdkClient.accountID),
		Sql:       cf.F(query),
	})
	if err != nil {
		return nil, NormalizeError(err, false)
	}

	applied := make(map[string]string)
	if res != nil && len(res.Result) > 0 {
		for _, qRes := range res.Result {
			for _, row := range qRes.Results {
				if rMap, ok := row.(map[string]any); ok {
					id, _ := rMap["migration_id"].(string)
					csum, _ := rMap["checksum"].(string)
					if id != "" {
						applied[id] = csum
					}
				}
			}
		}
	}

	return applied, nil
}

func escapeSQL(s string) string {
	return strings.ReplaceAll(s, "'", "''")
}
