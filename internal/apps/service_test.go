package apps_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

func TestApps_ConstructorValidation(t *testing.T) {
	defer func() {
		if r := recover(); r == nil {
			t.Fatal("expected panic when repoProvisioner is nil, got nil")
		}
	}()

	apps.NewService(nil, nil)
}

func TestApps_Create_RepositoryProvisioningAndRetry(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping test; database connection failed:", err)
	}
	defer db.Close()

	ctx := context.Background()

	// Fetch dev workspace
	var wsp struct {
		ID uuid.UUID `bun:"id"`
	}
	err = db.NewSelect().
		Table("workspaces").
		Column("id").
		Limit(1).
		Scan(ctx, &wsp)
	if err != nil {
		t.Skip("no workspace found in database, skipping:", err)
	}

	actor := identity.Actor{
		ID:          "usr_test",
		Type:        identity.ActorTypeHuman,
		WorkspaceID: id.Format(id.PrefixWorkspace, wsp.ID),
	}

	provisionAttempts := 0
	failProvision := true

	mockProvisioner := apps.RepositoryProvisionerFunc(func(ctx context.Context, appID uuid.UUID, appName string) error {
		provisionAttempts++
		if failProvision {
			return errors.New("simulated github provisioning failure")
		}
		return nil
	})

	svc := apps.NewService(db, mockProvisioner)
	idempKey := "test-idemp-" + uuid.New().String()[:8]
	cmd := apps.CreateAppCommand{
		Name:           "Test Provisioning App " + uuid.New().String()[:6],
		IdempotencyKey: idempKey,
	}

	// 1. First attempt: DB succeeds, but provisioning fails -> returns error
	_, _, err = svc.Create(ctx, actor, cmd)
	if err == nil {
		t.Fatal("expected error from failed provisioning, got nil")
	}
	if provisionAttempts != 1 {
		t.Fatalf("expected 1 provision attempt, got %d", provisionAttempts)
	}

	// 2. Second attempt with same idempotency key: DB hit from cache, provisioning succeeds
	failProvision = false
	app, env, err := svc.Create(ctx, actor, cmd)
	if err != nil {
		t.Fatalf("expected successful retry with idempotency key, got: %v", err)
	}
	if app == nil || env == nil {
		t.Fatal("expected non-nil app and env")
	}
	if provisionAttempts != 2 {
		t.Fatalf("expected 2 provision attempts after retry, got %d", provisionAttempts)
	}

	// Cleanup
	_, _ = db.NewDelete().Table("apps").Where("id = ?", app.ID).Exec(ctx)
}
