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

// RunMigrations applies pending migrations to a D1 database using VibeEasy's authoritative ledger engine.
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
	appliedMap, appliedOrder, err := client.GetAppliedMigrations(ctx, databaseID)
	if err != nil {
		return fmt.Errorf("read migration ledger: %w", err)
	}

	// 3. Evaluate migration plan using unified ledger engine
	plan, err := EvaluateLedger(appliedMap, appliedOrder, migrations, artifactID, time.Now().UTC())
	if err != nil {
		return err
	}

	// 4. Apply each pending migration
	for i, mig := range plan.Pending {
		if err := client.ExecuteSQL(ctx, databaseID, []string{mig.SQL}); err != nil {
			return apperror.Wrap(
				apperror.CodeMigrationFailed,
				fmt.Sprintf("failed to apply migration %q: %v", mig.ID, err),
				err,
			)
		}

		if err := client.ExecuteSQL(ctx, databaseID, []string{plan.InsertSQL[i]}); err != nil {
			return fmt.Errorf("record migration %q in ledger: %w", mig.ID, err)
		}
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

// GetAppliedMigrations fetches the migration ledger from D1.
func (c *SDKClient) GetAppliedMigrations(ctx context.Context, databaseID string) (map[string]string, []string, error) {
	query := "SELECT migration_id, checksum FROM _vibeeasy_migrations ORDER BY applied_at ASC, rowid ASC;"
	res, err := c.client.D1.Database.Query(ctx, databaseID, d1.DatabaseQueryParams{
		AccountID: cf.F(c.accountID),
		Sql:       cf.F(query),
	})
	if err != nil {
		return nil, nil, NormalizeError(err, false)
	}

	applied := make(map[string]string)
	var order []string
	if res != nil && len(res.Result) > 0 {
		for _, qRes := range res.Result {
			for _, row := range qRes.Results {
				if rMap, ok := row.(map[string]any); ok {
					id, _ := rMap["migration_id"].(string)
					csum, _ := rMap["checksum"].(string)
					if id != "" {
						applied[id] = csum
						order = append(order, id)
					}
				}
			}
		}
	}

	return applied, order, nil
}

func escapeSQL(s string) string {
	return strings.ReplaceAll(s, "'", "''")
}
