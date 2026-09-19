package operations

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

func TestOperationsService(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()

	wspID := uuid.New()
	appID := uuid.New()
	envID := uuid.New()
	opID := uuid.New()

	wspPrefixed := id.Format(id.PrefixWorkspace, wspID)

	_, err = db.ExecContext(ctx, "INSERT INTO workspaces (id, name, slug) VALUES (?, 'OpsWsp', ?)", wspID, "wsp-"+wspID.String()[:8])
	if err != nil {
		t.Fatalf("insert workspace: %v", err)
	}
	defer func() {
		_, _ = db.ExecContext(ctx, "DELETE FROM workspaces WHERE id = ?", wspID)
	}()

	_, err = db.ExecContext(ctx, "INSERT INTO apps (id, workspace_id, name, slug) VALUES (?, ?, 'OpsApp', ?)", appID, wspID, "app-"+appID.String()[:8])
	if err != nil {
		t.Fatalf("insert app: %v", err)
	}

	_, err = db.ExecContext(ctx, "INSERT INTO environments (id, app_id, name, is_busy, active_operation_id) VALUES (?, ?, 'sandbox', true, ?)", envID, appID, opID)
	if err != nil {
		t.Fatalf("insert environment: %v", err)
	}

	leaseOwner := "w1"
	op := &Operation{
		ID:              opID,
		Type:            "deploy_sandbox",
		WorkspaceID:     wspID,
		AppID:           appID,
		EnvironmentID:   envID,
		Status:          StatusRunning,
		CurrentPhase:    PhaseMigrate,
		RequestedBy:     "dev-user",
		LeaseOwner:      &leaseOwner,
		LeaseGeneration: 1,
	}
	_, err = db.NewInsert().Model(op).Exec(ctx)
	if err != nil {
		t.Fatalf("insert operation: %v", err)
	}

	store := NewStore(db)
	svc := NewService(db, store)

	// 1. Checkpoint a step
	err = store.CheckpointStep(ctx, opID, PhaseMigrate, StatusSucceeded, PhaseMigrate, StatusRunning, "w1", 1, nil, map[string]any{"migrated": true}, nil, nil)
	if err != nil {
		t.Fatalf("checkpoint step: %v", err)
	}

	// 2. Test Get with authorized actor
	authActor := identity.Actor{
		ID:          "usr_test",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: wspPrefixed,
	}
	fetchedOp, err := svc.Get(ctx, authActor, opID)
	if err != nil {
		t.Fatalf("svc.Get failed: %v", err)
	}
	if fetchedOp.ID != opID {
		t.Errorf("expected op ID %s, got %s", opID, fetchedOp.ID)
	}

	// 3. Test Get with unauthorized actor
	unauthActor := identity.Actor{
		ID:          "usr_other",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: "wsp_00000000000000000000000000",
	}
	_, err = svc.Get(ctx, unauthActor, opID)
	if err == nil {
		t.Fatal("expected unauthorized error, got nil")
	}

	// 4. Test GetSteps
	steps, err := svc.GetSteps(ctx, authActor, opID)
	if err != nil {
		t.Fatalf("svc.GetSteps failed: %v", err)
	}
	if len(steps) != 1 || steps[0].Name != PhaseMigrate {
		t.Fatalf("unexpected steps returned: %+v", steps)
	}

	// 5. Test Cancel
	err = svc.Cancel(ctx, authActor, opID)
	if err != nil {
		t.Fatalf("svc.Cancel failed: %v", err)
	}

	// Verify cancellation flag is set
	reloadedOp, err := svc.Get(ctx, authActor, opID)
	if err != nil {
		t.Fatalf("reload op: %v", err)
	}
	if !reloadedOp.CancellationRequested {
		t.Errorf("expected CancellationRequested to be true")
	}

	// 6. Test Cancel on terminal status returns invalid state error
	_, err = db.NewUpdate().
		Model((*Operation)(nil)).
		Set("status = ?", StatusSucceeded).
		Where("id = ?", opID).
		Exec(ctx)
	if err != nil {
		t.Fatalf("update op to succeeded: %v", err)
	}

	err = svc.Cancel(ctx, authActor, opID)
	if err == nil {
		t.Fatal("expected error canceling succeeded op, got nil")
	}
	if apperror.GetCode(err) != apperror.CodeInvalidState {
		t.Fatalf("expected CodeInvalidState, got %v", err)
	}
}
