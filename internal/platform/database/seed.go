package database

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
)

// SeedDevData populates the development database with baseline entities idempotently:
// - Workspace: "Personal" (slug: "personal")
// - User: "Dev User" (email: "dev@vibeeasy.local", role: "admin")
// - App: "TestBoard" (slug: "testboard")
// - Environment: "sandbox"
func SeedDevData(ctx context.Context, db *bun.DB) error {
	now := time.Now().UTC()

	// 1. Ensure personal workspace exists
	workspaceID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate workspace uuid: %w", err)
	}

	res, err := db.NewInsert().
		Model(&struct {
			bun.BaseModel `bun:"table:workspaces"`
			ID            uuid.UUID `bun:"id,pk,type:uuid"`
			Name          string    `bun:"name"`
			Slug          string    `bun:"slug"`
			CreatedAt     time.Time `bun:"created_at"`
			UpdatedAt     time.Time `bun:"updated_at"`
		}{
			ID:        workspaceID,
			Name:      "Personal",
			Slug:      "personal",
			CreatedAt: now,
			UpdatedAt: now,
		}).
		On("CONFLICT (slug) DO NOTHING").
		Exec(ctx)
	if err != nil {
		return Normalize(fmt.Errorf("seed workspace: %w", err))
	}

	// Fetch existing workspace ID if conflict occurred
	var existingWorkspace struct {
		ID uuid.UUID `bun:"id"`
	}
	err = db.NewSelect().
		Table("workspaces").
		Column("id").
		Where("slug = ?", "personal").
		Scan(ctx, &existingWorkspace)
	if err != nil {
		return Normalize(fmt.Errorf("query personal workspace: %w", err))
	}
	workspaceID = existingWorkspace.ID

	// 2. Ensure dev user exists
	userID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate user uuid: %w", err)
	}

	_, err = db.NewInsert().
		Model(&struct {
			bun.BaseModel `bun:"table:users"`
			ID            uuid.UUID `bun:"id,pk,type:uuid"`
			Email         string    `bun:"email"`
			Name          string    `bun:"name"`
			Role          string    `bun:"role"`
			CreatedAt     time.Time `bun:"created_at"`
			UpdatedAt     time.Time `bun:"updated_at"`
		}{
			ID:        userID,
			Email:     "dev@vibeeasy.local",
			Name:      "Dev User",
			Role:      "admin",
			CreatedAt: now,
			UpdatedAt: now,
		}).
		On("CONFLICT (email) DO NOTHING").
		Exec(ctx)
	if err != nil {
		return Normalize(fmt.Errorf("seed user: %w", err))
	}

	// Fetch existing user ID
	var existingUser struct {
		ID uuid.UUID `bun:"id"`
	}
	err = db.NewSelect().
		Table("users").
		Column("id").
		Where("email = ?", "dev@vibeeasy.local").
		Scan(ctx, &existingUser)
	if err != nil {
		return Normalize(fmt.Errorf("query dev user: %w", err))
	}
	userID = existingUser.ID

	// 3. Ensure membership exists
	_, err = db.NewInsert().
		Model(&struct {
			bun.BaseModel `bun:"table:workspace_members"`
			WorkspaceID   uuid.UUID `bun:"workspace_id,pk,type:uuid"`
			UserID        uuid.UUID `bun:"user_id,pk,type:uuid"`
			Role          string    `bun:"role"`
			CreatedAt     time.Time `bun:"created_at"`
		}{
			WorkspaceID: workspaceID,
			UserID:      userID,
			Role:        "owner",
			CreatedAt:   now,
		}).
		On("CONFLICT (workspace_id, user_id) DO NOTHING").
		Exec(ctx)
	if err != nil {
		return Normalize(fmt.Errorf("seed workspace member: %w", err))
	}

	// 4. Ensure TestBoard app exists
	appID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate app uuid: %w", err)
	}

	_, err = db.NewInsert().
		Model(&struct {
			bun.BaseModel `bun:"table:apps"`
			ID            uuid.UUID `bun:"id,pk,type:uuid"`
			WorkspaceID   uuid.UUID `bun:"workspace_id,type:uuid"`
			Name          string    `bun:"name"`
			Slug          string    `bun:"slug"`
			CreatedAt     time.Time `bun:"created_at"`
			UpdatedAt     time.Time `bun:"updated_at"`
		}{
			ID:          appID,
			WorkspaceID: workspaceID,
			Name:        "TestBoard",
			Slug:        "testboard",
			CreatedAt:   now,
			UpdatedAt:   now,
		}).
		On("CONFLICT (workspace_id, slug) DO NOTHING").
		Exec(ctx)
	if err != nil {
		return Normalize(fmt.Errorf("seed app: %w", err))
	}

	// Fetch existing app ID
	var existingApp struct {
		ID uuid.UUID `bun:"id"`
	}
	err = db.NewSelect().
		Table("apps").
		Column("id").
		Where("workspace_id = ? AND slug = ?", workspaceID, "testboard").
		Scan(ctx, &existingApp)
	if err != nil {
		return Normalize(fmt.Errorf("query testboard app: %w", err))
	}
	appID = existingApp.ID

	// 5. Ensure sandbox environment exists
	envID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate env uuid: %w", err)
	}

	_, err = db.NewInsert().
		Model(&struct {
			bun.BaseModel `bun:"table:environments"`
			ID            uuid.UUID `bun:"id,pk,type:uuid"`
			AppID         uuid.UUID `bun:"app_id,type:uuid"`
			Name          string    `bun:"name"`
			IsBusy        bool      `bun:"is_busy"`
			CreatedAt     time.Time `bun:"created_at"`
			UpdatedAt     time.Time `bun:"updated_at"`
		}{
			ID:        envID,
			AppID:     appID,
			Name:      "sandbox",
			IsBusy:    false,
			CreatedAt: now,
			UpdatedAt: now,
		}).
		On("CONFLICT (app_id, name) DO NOTHING").
		Exec(ctx)
	if err != nil {
		return Normalize(fmt.Errorf("seed sandbox environment: %w", err))
	}

	_ = res
	return nil
}
