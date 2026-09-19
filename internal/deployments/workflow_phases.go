package deployments

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

type workflowState struct {
	op             *operations.Operation
	dep            *Deployment
	art            *artifacts.Artifact
	manifest       *artifacts.ManifestV1
	succeededSteps map[string]operations.OperationStep
	d1DatabaseID   string
	assetsJWT      string
	deployedURL    string
}

func (e *WorkflowEngine) phaseValidateArtifact(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	if _, done := s.succeededSteps[operations.PhaseValidateArtifact]; done {
		return nil
	}

	if err := e.checkCancellation(ctx, ec, operations.PhaseValidateArtifact); err != nil {
		return err
	}

	if s.art.Status != artifacts.StatusReady {
		return e.failOperation(ctx, ec, operations.PhaseValidateArtifact, "ARTIFACT_NOT_READY", "artifact is not in ready status")
	}

	if s.art.WorkspaceID != s.dep.WorkspaceID || s.art.AppID != s.dep.AppID {
		return e.failOperation(ctx, ec, operations.PhaseValidateArtifact, "ARTIFACT_INVALID", "artifact does not belong to deployment workspace/app")
	}

	return e.operationsStore.CheckpointStep(
		ctx, s.op.ID, operations.PhaseValidateArtifact,
		operations.StatusSucceeded, operations.PhaseValidateArtifact,
		operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
		nil, nil, nil, nil,
	)
}

func (e *WorkflowEngine) phaseEnsureDatabase(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	if step, done := s.succeededSteps[operations.PhaseEnsureDatabase]; done {
		if id, ok := step.Output["d1_database_id"].(string); ok {
			s.d1DatabaseID = id
		}
		return nil
	}

	if err := e.checkCancellation(ctx, ec, operations.PhaseEnsureDatabase); err != nil {
		return err
	}

	hasD1 := false
	if s.manifest != nil {
		for _, b := range s.manifest.Bindings {
			if b.Type == "d1" {
				hasD1 = true
				break
			}
		}
	}

	var output map[string]any
	if hasD1 {
		dbID, err := e.cloudflareClient.EnsureDatabase(ctx, s.dep.AppID, "sandbox")
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseEnsureDatabase, "DATABASE_PROVISION_FAILED", err.Error())
		}
		s.d1DatabaseID = dbID
		output = map[string]any{"d1_database_id": dbID}
	}

	return e.operationsStore.CheckpointStep(
		ctx, s.op.ID, operations.PhaseEnsureDatabase,
		operations.StatusSucceeded, operations.PhaseEnsureDatabase,
		operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
		nil, output, nil, nil,
	)
}

func (e *WorkflowEngine) phaseMigrate(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	if _, done := s.succeededSteps[operations.PhaseMigrate]; done {
		return nil
	}

	if err := e.checkCancellation(ctx, ec, operations.PhaseMigrate); err != nil {
		return err
	}

	if s.d1DatabaseID != "" && s.manifest != nil && len(s.manifest.Migrations) > 0 {
		migMap, err := extractFilesFromArchive(s.art.StoragePath)
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseMigrate, "ARTIFACT_READ_FAILED", err.Error())
		}

		var migs []cloudflare.Migration
		for _, m := range s.manifest.Migrations {
			sqlContent := migMap[filepath.Clean(m.Path)]
			migs = append(migs, cloudflare.Migration{
				ID:     m.ID,
				Path:   m.Path,
				SHA256: m.SHA256,
				SQL:    string(sqlContent),
			})
		}

		err = e.cloudflareClient.ApplyMigrations(ctx, s.d1DatabaseID, s.art.ID.String(), migs)
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseMigrate, "MIGRATION_FAILED", err.Error())
		}
	}

	return e.operationsStore.CheckpointStep(
		ctx, s.op.ID, operations.PhaseMigrate,
		operations.StatusSucceeded, operations.PhaseMigrate,
		operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
		nil, nil, nil, nil,
	)
}

func (e *WorkflowEngine) phaseUploadAssets(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	if step, done := s.succeededSteps[operations.PhaseUploadAssets]; done {
		if jwt, ok := step.Output["jwt"].(string); ok {
			s.assetsJWT = jwt
		}
		return nil
	}

	if err := e.checkCancellation(ctx, ec, operations.PhaseUploadAssets); err != nil {
		return err
	}

	output := map[string]any{}
	if s.manifest != nil && s.manifest.Assets != nil && strings.TrimSpace(s.manifest.Assets.Directory) != "" {
		archiveFiles, err := extractFilesFromArchive(s.art.StoragePath)
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseUploadAssets, "INVALID_ARTIFACT", "failed to extract artifact archive: "+err.Error())
		}

		assetDir := filepath.Clean(s.manifest.Assets.Directory)
		var assetFiles []cloudflare.AssetFile
		for path, content := range archiveFiles {
			cleanPath := filepath.Clean(path)
			prefix := assetDir + string(filepath.Separator)
			if assetDir == "." || strings.HasPrefix(cleanPath, prefix) {
				relPath := cleanPath
				if assetDir != "." {
					relPath = strings.TrimPrefix(cleanPath, prefix)
				}
				h := sha256.Sum256(content)
				assetFiles = append(assetFiles, cloudflare.AssetFile{
					Path:    filepath.ToSlash(relPath),
					Content: content,
					SHA256:  hex.EncodeToString(h[:]),
				})
			}
		}

		if len(assetFiles) > 0 {
			scriptName := cloudflare.ScriptName(s.dep.AppID, "sandbox")
			res, err := e.cloudflareClient.UploadAssets(ctx, cloudflare.UploadAssetsRequest{
				DispatchNamespace: "platform-dev",
				ScriptName:        scriptName,
				Assets:            assetFiles,
			})
			if err != nil {
				return e.failOperation(ctx, ec, operations.PhaseUploadAssets, "DEPLOYMENT_FAILED", "failed to upload static assets: "+err.Error())
			}
			s.assetsJWT = res.JWT
			output["jwt"] = s.assetsJWT
			output["asset_count"] = res.AssetCount
		}
	}

	return e.operationsStore.CheckpointStep(
		ctx, s.op.ID, operations.PhaseUploadAssets,
		operations.StatusSucceeded, operations.PhaseUploadAssets,
		operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
		nil, output, nil, nil,
	)
}

func (e *WorkflowEngine) phaseDeployWorker(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	if step, done := s.succeededSteps[operations.PhaseDeployWorker]; done {
		if u, ok := step.Output["url"].(string); ok {
			s.deployedURL = u
		}
		return nil
	}

	if err := e.checkCancellation(ctx, ec, operations.PhaseDeployWorker); err != nil {
		return err
	}

	if s.manifest == nil || strings.TrimSpace(s.manifest.Entrypoint) == "" {
		return e.failOperation(ctx, ec, operations.PhaseDeployWorker, "INVALID_ARTIFACT", "artifact manifest missing entrypoint")
	}

	migMap, err := extractFilesFromArchive(s.art.StoragePath)
	if err != nil {
		return e.failOperation(ctx, ec, operations.PhaseDeployWorker, "INVALID_ARTIFACT", "failed to extract artifact archive: "+err.Error())
	}

	entrypointContent := migMap[filepath.Clean(s.manifest.Entrypoint)]
	if len(entrypointContent) == 0 {
		return e.failOperation(ctx, ec, operations.PhaseDeployWorker, "INVALID_ARTIFACT", fmt.Sprintf("entrypoint file %q not found in artifact archive", s.manifest.Entrypoint))
	}

	scriptName := cloudflare.ScriptName(s.dep.AppID, "sandbox")
	d1Bindings := make(map[string]string)
	if s.d1DatabaseID != "" && s.manifest != nil {
		for _, b := range s.manifest.Bindings {
			if b.Type == "d1" {
				d1Bindings[b.Name] = s.d1DatabaseID
			}
		}
	}

	_, err = e.cloudflareClient.DeployWorker(ctx, cloudflare.DeployWorkerRequest{
		DispatchNamespace: "platform-dev",
		ScriptName:        scriptName,
		ScriptContent:     entrypointContent,
		D1Databases:       d1Bindings,
		AssetsJWT:         s.assetsJWT,
	})
	if err != nil {
		return e.failOperation(ctx, ec, operations.PhaseDeployWorker, "DEPLOYMENT_FAILED", err.Error())
	}

	s.deployedURL = fmt.Sprintf("https://%s.vibeeasy.dev", scriptName)
	output := map[string]any{"url": s.deployedURL}

	return e.operationsStore.CheckpointStep(
		ctx, s.op.ID, operations.PhaseDeployWorker,
		operations.StatusSucceeded, operations.PhaseDeployWorker,
		operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
		nil, output, nil, nil,
	)
}

func (e *WorkflowEngine) phaseHealthcheck(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	if _, done := s.succeededSteps[operations.PhaseHealthCheck]; done {
		return nil
	}

	if err := e.checkCancellation(ctx, ec, operations.PhaseHealthCheck); err != nil {
		return err
	}

	if s.deployedURL != "" {
		err := Probe(ctx, s.deployedURL, e.httpClient, 3)
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseHealthCheck, "HEALTH_CHECK_FAILED", err.Error())
		}
	}

	return e.operationsStore.CheckpointStep(
		ctx, s.op.ID, operations.PhaseHealthCheck,
		operations.StatusSucceeded, operations.PhaseHealthCheck,
		operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
		nil, nil, nil, nil,
	)
}

func (e *WorkflowEngine) phaseActivateDeployment(ctx context.Context, ec ExecutionContext, s *workflowState) error {
	now := time.Now().UTC()
	return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		// 1. Mark deployment active and update URL
		s.dep.Status = StatusActive
		s.dep.DeployedAt = &now
		s.dep.URL = &s.deployedURL

		_, err := tx.NewUpdate().
			Model(s.dep).
			Column("status", "deployed_at", "url").
			WherePK().
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("update deployment: %w", err)
		}

		// 2. Mark previous deployments for this environment as superseded
		_, err = tx.NewUpdate().
			Model((*Deployment)(nil)).
			Set("status = ?", StatusSuperseded).
			Where("environment_id = ?", s.dep.EnvironmentID).
			Where("id != ?", s.dep.ID).
			Where("status = ?", StatusActive).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("supersede old deployments: %w", err)
		}

		// 3. Clear environment is_busy mutex lock
		_, err = tx.NewUpdate().
			Table("environments").
			Set("is_busy = false").
			Set("active_operation_id = NULL").
			Where("id = ?", s.dep.EnvironmentID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("unlock environment: %w", err)
		}

		// 4. Mark operation completed & succeeded atomically
		err = e.operationsStore.CheckpointStepTx(
			ctx, tx, s.op.ID, operations.PhaseComplete,
			operations.StatusSucceeded, operations.PhaseComplete,
			operations.StatusSucceeded, ec.LeaseOwner, ec.LeaseGeneration,
			nil, map[string]any{"deployment_id": s.dep.ID.String(), "url": s.deployedURL}, nil, nil,
		)
		if err != nil {
			return err
		}

		return nil
	})
}
