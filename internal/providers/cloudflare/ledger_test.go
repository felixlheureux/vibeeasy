package cloudflare

import (
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/apperror"
)

func TestEvaluateLedger(t *testing.T) {
	now := time.Date(2026, 9, 18, 12, 0, 0, 0, time.UTC)
	artifactID := "art_123"

	mig1 := Migration{ID: "0001_init", Path: "migrations/0001_init.sql", SHA256: "hash1", SQL: "CREATE TABLE t1 (id INT);"}
	mig2 := Migration{ID: "0002_users", Path: "migrations/0002_users.sql", SHA256: "hash2", SQL: "CREATE TABLE t2 (id INT);"}
	mig3 := Migration{ID: "0003_orders", Path: "migrations/0003_orders.sql", SHA256: "hash3", SQL: "CREATE TABLE t3 (id INT);"}

	t.Run("fresh migrations on empty ledger", func(t *testing.T) {
		plan, err := EvaluateLedger(nil, nil, []Migration{mig1, mig2}, artifactID, now)
		if err != nil {
			t.Fatalf("expected success on empty ledger, got: %v", err)
		}
		if len(plan.Pending) != 2 {
			t.Fatalf("expected 2 pending migrations, got %d", len(plan.Pending))
		}
		if len(plan.InsertSQL) != 2 {
			t.Fatalf("expected 2 insert statements, got %d", len(plan.InsertSQL))
		}
		if plan.Pending[0].ID != "0001_init" || plan.Pending[1].ID != "0002_users" {
			t.Fatalf("unexpected pending migrations: %+v", plan.Pending)
		}
	})

	t.Run("idempotent re-run of identical migrations", func(t *testing.T) {
		appliedChecksums := map[string]string{
			"0001_init":  "hash1",
			"0002_users": "hash2",
		}
		appliedOrder := []string{"0001_init", "0002_users"}

		plan, err := EvaluateLedger(appliedChecksums, appliedOrder, []Migration{mig1, mig2}, artifactID, now)
		if err != nil {
			t.Fatalf("expected success on identical re-run, got: %v", err)
		}
		if len(plan.Pending) != 0 {
			t.Fatalf("expected 0 pending migrations, got %d", len(plan.Pending))
		}
		if len(plan.InsertSQL) != 0 {
			t.Fatalf("expected 0 insert statements, got %d", len(plan.InsertSQL))
		}
	})

	t.Run("forward migration appending new migration", func(t *testing.T) {
		appliedChecksums := map[string]string{
			"0001_init":  "hash1",
			"0002_users": "hash2",
		}
		appliedOrder := []string{"0001_init", "0002_users"}

		plan, err := EvaluateLedger(appliedChecksums, appliedOrder, []Migration{mig1, mig2, mig3}, artifactID, now)
		if err != nil {
			t.Fatalf("expected success on forward migration, got: %v", err)
		}
		if len(plan.Pending) != 1 {
			t.Fatalf("expected 1 pending migration, got %d", len(plan.Pending))
		}
		if plan.Pending[0].ID != "0003_orders" {
			t.Fatalf("expected pending migration 0003_orders, got %s", plan.Pending[0].ID)
		}
		if len(plan.InsertSQL) != 1 {
			t.Fatalf("expected 1 insert SQL, got %d", len(plan.InsertSQL))
		}
	})

	t.Run("rejection of modified migration checksum (destructive drift)", func(t *testing.T) {
		appliedChecksums := map[string]string{
			"0001_init":  "hash1",
			"0002_users": "hash2",
		}
		appliedOrder := []string{"0001_init", "0002_users"}

		tamperedMig2 := Migration{ID: "0002_users", Path: "migrations/0002_users.sql", SHA256: "tampered_hash", SQL: "DROP TABLE t1;"}

		_, err := EvaluateLedger(appliedChecksums, appliedOrder, []Migration{mig1, tamperedMig2}, artifactID, now)
		if err == nil {
			t.Fatal("expected error on tampered checksum, got nil")
		}
		if apperror.GetCode(err) != apperror.CodeMigrationFailed {
			t.Fatalf("expected CodeMigrationFailed, got %v", apperror.GetCode(err))
		}
	})

	t.Run("rejection of out-of-order migrations", func(t *testing.T) {
		appliedChecksums := map[string]string{
			"0001_init":  "hash1",
			"0002_users": "hash2",
		}
		appliedOrder := []string{"0001_init", "0002_users"}

		// Incoming has mig2 first, then mig1
		_, err := EvaluateLedger(appliedChecksums, appliedOrder, []Migration{mig2, mig1}, artifactID, now)
		if err == nil {
			t.Fatal("expected error on out-of-order migration, got nil")
		}
		if apperror.GetCode(err) != apperror.CodeMigrationFailed {
			t.Fatalf("expected CodeMigrationFailed, got %v", apperror.GetCode(err))
		}
	})

	t.Run("rejection of truncated migration history", func(t *testing.T) {
		appliedChecksums := map[string]string{
			"0001_init":  "hash1",
			"0002_users": "hash2",
		}
		appliedOrder := []string{"0001_init", "0002_users"}

		// Incoming only has mig1
		_, err := EvaluateLedger(appliedChecksums, appliedOrder, []Migration{mig1}, artifactID, now)
		if err == nil {
			t.Fatal("expected error on truncated migration history, got nil")
		}
		if apperror.GetCode(err) != apperror.CodeMigrationFailed {
			t.Fatalf("expected CodeMigrationFailed, got %v", apperror.GetCode(err))
		}
	})
}
