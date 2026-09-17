package audit

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

func TestAudit_Record(t *testing.T) {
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
	svc := NewService(db)

	// Fetch existing seeded personal workspace
	var wsp struct {
		ID uuid.UUID `bun:"id"`
	}
	err = db.NewSelect().
		Table("workspaces").
		Column("id").
		Where("slug = ?", "personal").
		Scan(ctx, &wsp)
	if err != nil {
		t.Fatalf("failed to query personal workspace: %v", err)
	}

	entry := Entry{
		WorkspaceID: wsp.ID,
		Actor: identity.Actor{
			ID:   "usr_dev_admin",
			Type: identity.ActorTypeHuman,
			Role: "admin",
		},
		Action:       "secrets.create",
		ResourceType: "secret",
		ResourceID:   "sec_0191eb10a2b9",
		Metadata:     map[string]any{"secret_name": "API_KEY"},
		RequestID:    "req_test123",
	}

	if err := svc.RecordStandalone(ctx, entry); err != nil {
		t.Fatalf("failed to record audit entry: %v", err)
	}

	var found AuditLog
	err = db.NewSelect().
		Model(&found).
		Where("request_id = ?", "req_test123").
		Scan(ctx)
	if err != nil {
		t.Fatalf("failed to query written audit log: %v", err)
	}

	if found.Action != "secrets.create" {
		t.Errorf("expected action 'secrets.create', got '%s'", found.Action)
	}
	if found.ActorID != "usr_dev_admin" {
		t.Errorf("expected actor ID 'usr_dev_admin', got '%s'", found.ActorID)
	}
	if found.ResourceType != "secret" {
		t.Errorf("expected resource_type 'secret', got '%s'", found.ResourceType)
	}
}
