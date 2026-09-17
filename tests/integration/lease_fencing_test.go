package integration

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/testapp"
	"github.com/vibeeasy/platform/internal/worker"
)

func TestDeploySandbox_StaleWorkerFencedOut(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	// 1. Create test workspace and operation in DB
	wspUUID, err := testapp.SeedWorkspace(ctx, app.DB, "Fencing Workspace", "fence-wsp-"+uuid.New().String()[:8])
	if err != nil {
		t.Fatalf("seed workspace: %v", err)
	}

	appUUID, envUUID, err := testapp.SeedApp(ctx, app.DB, wspUUID, "Fencing App", "fence-app-"+uuid.New().String()[:8])
	if err != nil {
		t.Fatalf("seed app: %v", err)
	}

	opUUID, _ := uuid.NewV7()
	now := time.Now().UTC()
	op := &operations.Operation{
		ID:            opUUID,
		Type:          "deploy_sandbox",
		WorkspaceID:   wspUUID,
		AppID:         appUUID,
		EnvironmentID: envUUID,
		Status:        operations.StatusPending,
		CurrentPhase:  operations.PhaseInitialized,
		RequestedBy:   "tester",
		RequestedAt:   now,
	}
	_, err = app.DB.NewInsert().Model(op).Exec(ctx)
	if err != nil {
		t.Fatalf("insert operation: %v", err)
	}

	// 2. Worker 1 claims lease with short duration (e.g. 50ms)
	lm1 := worker.NewLeaseManager(app.DB, "worker-primary", 50*time.Millisecond)
	gen1, err := lm1.AcquireLease(ctx, opUUID)
	if err != nil {
		t.Fatalf("worker 1 acquire lease: %v", err)
	}
	if gen1 != 1 {
		t.Fatalf("expected initial generation 1, got %d", gen1)
	}

	// 3. Worker 1 goes to sleep, lease expires
	time.Sleep(100 * time.Millisecond)

	// 4. Worker 2 detects expired lease and claims it with generation 2
	lm2 := worker.NewLeaseManager(app.DB, "worker-secondary", 30*time.Second)
	gen2, err := lm2.AcquireLease(ctx, opUUID)
	if err != nil {
		t.Fatalf("worker 2 acquire lease: %v", err)
	}
	if gen2 != 2 {
		t.Fatalf("expected incremented generation 2, got %d", gen2)
	}

	// 5. Worker 1 wakes up and attempts to heartbeat / extend its lease using generation 1
	err = lm1.ExtendLease(ctx, opUUID, gen1)
	if !errors.Is(err, worker.ErrFencedOut) {
		t.Fatalf("expected worker 1 to be fenced out with ErrFencedOut, got error: %v", err)
	}

	// 6. Worker 2 extends its active lease with generation 2 successfully
	err = lm2.ExtendLease(ctx, opUUID, gen2)
	if err != nil {
		t.Fatalf("worker 2 should successfully extend its valid lease, got: %v", err)
	}
}
