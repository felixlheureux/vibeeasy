package worker

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
)

func TestLeaseManager_FencingTokenRejection(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	opID := uuid.New()

	_, err = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'Lease Wsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	if err != nil {
		t.Fatalf("insert test workspace: %v", err)
	}
	defer func() {
		_, _ = db.ExecContext(context.Background(), "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, err = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'Lease App', ?)", appID, wspID, "app-"+appID.String()[:8])
	if err != nil {
		t.Fatalf("insert test app: %v", err)
	}

	_, err = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name) VALUES (?, ?, 'sandbox')", envID, appID)
	if err != nil {
		t.Fatalf("insert test environment: %v", err)
	}

	_, err = db.ExecContext(ctx, `
		INSERT INTO operations (id, type, workspace_id, app_id, environment_id, status, requested_by, lease_generation)
		VALUES (?, 'deploy_sandbox', ?, ?, ?, 'pending', 'test-actor', 0);
	`, opID, wspID, appID, envID)
	if err != nil {
		t.Fatalf("failed to insert test operation: %v", err)
	}

	// 1. Worker A acquires lease with short duration (100ms)
	lmA := NewLeaseManager(db, "worker-A", 100*time.Millisecond)
	genA, err := lmA.AcquireLease(ctx, opID)
	if err != nil {
		t.Fatalf("worker-A failed to acquire lease: %v", err)
	}
	if genA != 1 {
		t.Fatalf("expected generation 1, got %d", genA)
	}

	// 2. Worker A extends lease successfully before expiration
	if err := lmA.ExtendLease(ctx, opID, genA); err != nil {
		t.Fatalf("worker-A failed to extend active lease: %v", err)
	}

	// 3. Wait for Worker A's lease to expire
	time.Sleep(150 * time.Millisecond)

	// 4. Worker B acquires expired lease -> lease_generation increments to 2
	lmB := NewLeaseManager(db, "worker-B", 1*time.Second)
	genB, err := lmB.AcquireLease(ctx, opID)
	if err != nil {
		t.Fatalf("worker-B failed to acquire expired lease: %v", err)
	}
	if genB != 2 {
		t.Fatalf("expected generation 2, got %d", genB)
	}

	// 5. Worker A wakes up and attempts to extend its old lease (generation 1)
	// Must fail with ErrFencedOut
	err = lmA.ExtendLease(ctx, opID, genA)
	if err == nil {
		t.Fatal("expected worker-A to be fenced out, but ExtendLease succeeded")
	}
	if !errors.Is(err, ErrFencedOut) {
		t.Fatalf("expected ErrFencedOut, got %v", err)
	}

	// 6. Worker B releases the lease upon completion
	if err := lmB.ReleaseLease(ctx, opID, genB); err != nil {
		t.Fatalf("worker-B failed to release lease: %v", err)
	}
}
