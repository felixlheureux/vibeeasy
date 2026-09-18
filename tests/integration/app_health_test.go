package integration

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/deployments"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestAppHealth_DecoupleActiveServingFromFailedAttempt(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	require.NoError(t, err)
	defer app.Drain()

	actor := testapp.DevAdminActor()
	wspUUID, err := id.Parse(id.PrefixWorkspace, actor.WorkspaceID)
	require.NoError(t, err)

	// 1. Create app and sandbox environment
	createdApp, env, err := app.Apps.Create(ctx, actor, apps.CreateAppCommand{
		Name: "Health Test App",
		Slug: "health-test-app",
	})
	require.NoError(t, err)

	// 2. Initially, no deployments exist -> not_deployed
	initialHealth, err := app.Apps.GetEnvironmentHealth(ctx, actor, env.ID)
	require.NoError(t, err)
	require.Equal(t, "not_deployed", initialHealth.Status)
	require.Nil(t, initialHealth.ActiveDeploymentID)

	// 3. Create active deployment v1
	v1ID, err := uuid.NewV7()
	require.NoError(t, err)
	art1ID, err := uuid.NewV7()
	require.NoError(t, err)
	art2ID, err := uuid.NewV7()
	require.NoError(t, err)
	urlV1 := "https://v1.example.workers.dev"
	now := time.Now().UTC()

	// Insert artifacts rows to satisfy FK
	_, err = app.DB.ExecContext(ctx, `
		INSERT INTO artifacts (id, workspace_id, app_id, sha256, status, byte_size, storage_path, manifest, created_at)
		VALUES (?, ?, ?, 'sha-1', 'ready', 100, '/path/1', '{}', ?),
		       (?, ?, ?, 'sha-2', 'ready', 100, '/path/2', '{}', ?)
	`, art1ID, wspUUID, createdApp.ID, now, art2ID, wspUUID, createdApp.ID, now)
	require.NoError(t, err)

	v1Dep := &deployments.Deployment{
		ID:            v1ID,
		WorkspaceID:   wspUUID,
		AppID:         createdApp.ID,
		EnvironmentID: env.ID,
		ArtifactID:    art1ID,
		Status:        deployments.StatusActive,
		URL:           &urlV1,
		CreatedAt:     now.Add(-10 * time.Minute),
		DeployedAt:    &now,
	}
	_, err = app.DB.NewInsert().Model(v1Dep).Exec(ctx)
	require.NoError(t, err)

	// Health check reports v1 as active and healthy
	healthV1, err := app.Apps.GetEnvironmentHealth(ctx, actor, env.ID)
	require.NoError(t, err)
	require.Equal(t, "healthy", healthV1.Status)
	require.NotNil(t, healthV1.ActiveDeploymentID)
	require.Equal(t, id.Format(id.PrefixDeployment, v1ID), *healthV1.ActiveDeploymentID)
	require.Equal(t, urlV1, *healthV1.ActiveDeploymentURL)

	// 4. Create subsequent deployment attempt v2 that failed
	v2ID, err := uuid.NewV7()
	require.NoError(t, err)
	nowV2 := time.Now().UTC().Add(1 * time.Minute)

	v2Dep := &deployments.Deployment{
		ID:            v2ID,
		WorkspaceID:   wspUUID,
		AppID:         createdApp.ID,
		EnvironmentID: env.ID,
		ArtifactID:    art2ID,
		Status:        deployments.StatusFailed,
		CreatedAt:     nowV2,
	}
	_, err = app.DB.NewInsert().Model(v2Dep).Exec(ctx)
	require.NoError(t, err)

	// 5. Verify TASK-R24: Serving health is STILL healthy pointing to v1,
	// with latest attempt noting the v2 failure
	healthAfterFail, err := app.Apps.GetEnvironmentHealth(ctx, actor, env.ID)
	require.NoError(t, err)
	require.Equal(t, "healthy", healthAfterFail.Status, "active serving health must remain healthy despite later failure")
	require.NotNil(t, healthAfterFail.ActiveDeploymentID)
	require.Equal(t, id.Format(id.PrefixDeployment, v1ID), *healthAfterFail.ActiveDeploymentID)
	require.Equal(t, urlV1, *healthAfterFail.ActiveDeploymentURL)

	require.NotNil(t, healthAfterFail.LatestAttemptID)
	require.Equal(t, id.Format(id.PrefixDeployment, v2ID), *healthAfterFail.LatestAttemptID)
	require.NotNil(t, healthAfterFail.LatestAttemptStatus)
	require.Equal(t, deployments.StatusFailed, *healthAfterFail.LatestAttemptStatus)
}
