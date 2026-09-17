package outbox

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
)

func TestOutbox_TransactionalAtomicity(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; postgres connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()
	aggregateID := uuid.New()

	// 1. Test Rollback Atomicity
	_ = database.RunInTx(ctx, db, func(ctx context.Context, tx bun.Tx) error {
		err := Enqueue(ctx, tx, "deployment", aggregateID, "deployment.failed", map[string]string{"state": "failed"}, nil)
		if err != nil {
			return err
		}
		// Force rollback
		return database.Normalize(context.Canceled)
	})

	// Verify event was NOT committed
	count, err := db.NewSelect().
		Table("outbox_events").
		Where("aggregate_id = ?", aggregateID).
		Count(ctx)
	if err != nil {
		t.Fatalf("failed to count outbox events: %v", err)
	}
	if count != 0 {
		t.Errorf("expected 0 outbox events after rollback, got %d", count)
	}

	// 2. Test Successful Commit
	err = database.RunInTx(ctx, db, func(ctx context.Context, tx bun.Tx) error {
		return Enqueue(ctx, tx, "deployment", aggregateID, "deployment.ready", map[string]string{"state": "ready"}, map[string]string{"trace_id": "tr_1"})
	})
	if err != nil {
		t.Fatalf("expected commit to succeed: %v", err)
	}

	var committed Event
	err = db.NewSelect().
		Model(&committed).
		Where("aggregate_id = ?", aggregateID).
		Scan(ctx)
	if err != nil {
		t.Fatalf("failed to find committed outbox event: %v", err)
	}
	if committed.Status != StatusPending {
		t.Errorf("expected status 'pending', got '%s'", committed.Status)
	}
	if committed.EventType != "deployment.ready" {
		t.Errorf("expected event_type 'deployment.ready', got '%s'", committed.EventType)
	}
}
