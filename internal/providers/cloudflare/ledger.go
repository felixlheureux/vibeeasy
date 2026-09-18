package cloudflare

import (
	"fmt"
	"strings"
	"time"

	"github.com/vibeeasy/platform/internal/apperror"
)

// LedgerPlan contains the migrations to execute and their corresponding ledger insert SQLs.
type LedgerPlan struct {
	Pending   []Migration
	InsertSQL []string
}

// EvaluateLedger evaluates incoming migrations against already applied migration records.
// It verifies:
// 1. Existing applied migrations match incoming checksums (detects destructive drift).
// 2. Incoming migrations do not alter past history or execute out of order.
// 3. Returns the list of pending migrations that must be executed and their ledger insert statements.
func EvaluateLedger(
	appliedChecksums map[string]string,
	appliedOrder []string,
	incoming []Migration,
	artifactID string,
	now time.Time,
) (*LedgerPlan, error) {
	if appliedChecksums == nil {
		appliedChecksums = make(map[string]string)
	}

	// 1. Verify that all previously applied migrations appear in incoming migrations
	// in the exact same prefix order and with identical checksums.
	if len(appliedOrder) > len(incoming) {
		return nil, apperror.New(
			apperror.CodeMigrationFailed,
			fmt.Sprintf("incoming migrations truncated: ledger has %d applied migrations but incoming has %d", len(appliedOrder), len(incoming)),
		)
	}

	for i, appliedID := range appliedOrder {
		if incoming[i].ID != appliedID {
			return nil, apperror.New(
				apperror.CodeMigrationFailed,
				fmt.Sprintf("out-of-order migration detected at index %d: expected %q from ledger history, got %q", i, appliedID, incoming[i].ID),
			)
		}
		expectedChecksum := appliedChecksums[appliedID]
		if !strings.EqualFold(expectedChecksum, incoming[i].SHA256) {
			return nil, apperror.New(
				apperror.CodeMigrationFailed,
				fmt.Sprintf("destructive drift detected for migration %q: ledger checksum %s does not match incoming checksum %s", appliedID, expectedChecksum, incoming[i].SHA256),
			)
		}
	}

	// 2. Any migrations beyond the applied count are pending new migrations
	pending := incoming[len(appliedOrder):]
	var insertSQL []string
	nowFormatted := now.UTC().Format(time.RFC3339)

	for _, mig := range pending {
		// Check for duplicate migration IDs
		if _, already := appliedChecksums[mig.ID]; already {
			return nil, apperror.New(
				apperror.CodeMigrationFailed,
				fmt.Sprintf("out-of-order or duplicate migration ID %q detected in incoming migrations", mig.ID),
			)
		}

		insert := fmt.Sprintf(
			"INSERT INTO _vibeeasy_migrations (migration_id, checksum, artifact_id, applied_at) VALUES ('%s', '%s', '%s', '%s');",
			escapeSQL(mig.ID),
			escapeSQL(mig.SHA256),
			escapeSQL(artifactID),
			nowFormatted,
		)
		insertSQL = append(insertSQL, insert)
	}

	return &LedgerPlan{
		Pending:   pending,
		InsertSQL: insertSQL,
	}, nil
}
