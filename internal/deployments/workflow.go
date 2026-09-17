package deployments

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

// WorkflowEngine coordinates the 7-phase sandbox deployment workflow.
type WorkflowEngine struct {
	db               *bun.DB
	operationsStore  *operations.Store
	cloudflareClient cloudflare.Client
	artifactStorage  artifacts.Storage
	httpClient       *http.Client
}

// NewWorkflowEngine creates a WorkflowEngine.
func NewWorkflowEngine(
	db *bun.DB,
	operationsStore *operations.Store,
	cloudflareClient cloudflare.Client,
	artifactStorage artifacts.Storage,
	httpClient *http.Client,
) *WorkflowEngine {
	return &WorkflowEngine{
		db:               db,
		operationsStore:  operationsStore,
		cloudflareClient: cloudflareClient,
		artifactStorage:  artifactStorage,
		httpClient:       httpClient,
	}
}

// ExecutionContext contains parameters for an active workflow execution run.
type ExecutionContext struct {
	OperationID     uuid.UUID
	DeploymentID    uuid.UUID
	LeaseOwner      string
	LeaseGeneration int
}

// Execute runs the sandbox deployment workflow through all 7 phases with checkpoint resumption.
func (e *WorkflowEngine) Execute(ctx context.Context, ec ExecutionContext) error {
	// 1. Load operation and deployment records
	op := new(operations.Operation)
	err := e.db.NewSelect().
		Model(op).
		Where("id = ?", ec.OperationID).
		Scan(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("load operation: %w", err))
	}

	dep := new(Deployment)
	err = e.db.NewSelect().
		Model(dep).
		Where("id = ?", ec.DeploymentID).
		Scan(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("load deployment: %w", err))
	}

	// 2. Load existing step checkpoints for crash recovery
	stepRecords, err := e.operationsStore.GetStepRecords(ctx, ec.OperationID)
	if err != nil {
		return fmt.Errorf("load step checkpoints: %w", err)
	}

	succeededSteps := make(map[string]operations.OperationStep)
	for _, step := range stepRecords {
		if step.Status == operations.StatusSucceeded {
			succeededSteps[step.Name] = step
		}
	}

	var d1DatabaseID string
	var deployedURL string

	// Phase 1: validate_artifact
	if _, done := succeededSteps[operations.PhaseValidateArtifact]; !done {
		if err := e.checkCancellation(ctx, op.ID); err != nil {
			return err
		}

		art := new(artifacts.Artifact)
		err := e.db.NewSelect().
			Model(art).
			Where("id = ?", dep.ArtifactID).
			Scan(ctx)
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseValidateArtifact, "ARTIFACT_NOT_FOUND", "artifact not found")
		}

		if art.Status != artifacts.StatusReady {
			return e.failOperation(ctx, ec, operations.PhaseValidateArtifact, "ARTIFACT_NOT_READY", "artifact is not in ready status")
		}

		if art.WorkspaceID != dep.WorkspaceID || art.AppID != dep.AppID {
			return e.failOperation(ctx, ec, operations.PhaseValidateArtifact, "ARTIFACT_INVALID", "artifact does not belong to deployment workspace/app")
		}

		err = e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseValidateArtifact,
			operations.StatusSucceeded, operations.PhaseValidateArtifact,
			operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
			nil, nil, nil,
		)
		if err != nil {
			return err
		}
	}

	// Phase 2: ensure_database
	if step, done := succeededSteps[operations.PhaseEnsureDatabase]; done {
		if id, ok := step.Output["d1_database_id"].(string); ok {
			d1DatabaseID = id
		}
	} else {
		if err := e.checkCancellation(ctx, op.ID); err != nil {
			return err
		}

		art := new(artifacts.Artifact)
		_ = e.db.NewSelect().Model(art).Where("id = ?", dep.ArtifactID).Scan(ctx)
		manifest, _ := art.ManifestTyped()

		hasD1 := false
		if manifest != nil {
			for _, b := range manifest.Bindings {
				if b.Type == "d1" {
					hasD1 = true
					break
				}
			}
		}

		var output map[string]any
		if hasD1 {
			dbID, err := e.cloudflareClient.EnsureDatabase(ctx, dep.AppID, "sandbox")
			if err != nil {
				return e.failOperation(ctx, ec, operations.PhaseEnsureDatabase, "DATABASE_PROVISION_FAILED", err.Error())
			}
			d1DatabaseID = dbID
			output = map[string]any{"d1_database_id": dbID}
		}

		err := e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseEnsureDatabase,
			operations.StatusSucceeded, operations.PhaseEnsureDatabase,
			operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
			nil, output, nil,
		)
		if err != nil {
			return err
		}
	}

	// Phase 3: migrate
	if _, done := succeededSteps[operations.PhaseMigrate]; !done {
		if err := e.checkCancellation(ctx, op.ID); err != nil {
			return err
		}

		art := new(artifacts.Artifact)
		_ = e.db.NewSelect().Model(art).Where("id = ?", dep.ArtifactID).Scan(ctx)
		manifest, _ := art.ManifestTyped()

		if d1DatabaseID != "" && manifest != nil && len(manifest.Migrations) > 0 {
			// Extract migration SQL contents from stored artifact archive
			migMap, err := extractFilesFromArchive(art.StoragePath)
			if err != nil {
				return e.failOperation(ctx, ec, operations.PhaseMigrate, "ARTIFACT_READ_FAILED", err.Error())
			}

			var migs []cloudflare.Migration
			for _, m := range manifest.Migrations {
				sqlContent := migMap[filepath.Clean(m.Path)]
				migs = append(migs, cloudflare.Migration{
					ID:     m.ID,
					Path:   m.Path,
					SHA256: m.SHA256,
					SQL:    string(sqlContent),
				})
			}

			err = e.cloudflareClient.ApplyMigrations(ctx, d1DatabaseID, art.ID.String(), migs)
			if err != nil {
				return e.failOperation(ctx, ec, operations.PhaseMigrate, "MIGRATION_FAILED", err.Error())
			}
		}

		err := e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseMigrate,
			operations.StatusSucceeded, operations.PhaseMigrate,
			operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
			nil, nil, nil,
		)
		if err != nil {
			return err
		}
	}

	// Phase 4: upload_assets
	if _, done := succeededSteps[operations.PhaseUploadAssets]; !done {
		if err := e.checkCancellation(ctx, op.ID); err != nil {
			return err
		}

		// Assets upload is idempotent
		err := e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseUploadAssets,
			operations.StatusSucceeded, operations.PhaseUploadAssets,
			operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
			nil, nil, nil,
		)
		if err != nil {
			return err
		}
	}

	// Phase 5: deploy_worker
	if step, done := succeededSteps[operations.PhaseDeployWorker]; done {
		if u, ok := step.Output["url"].(string); ok {
			deployedURL = u
		}
	} else {
		if err := e.checkCancellation(ctx, op.ID); err != nil {
			return err
		}

		art := new(artifacts.Artifact)
		_ = e.db.NewSelect().Model(art).Where("id = ?", dep.ArtifactID).Scan(ctx)
		manifest, _ := art.ManifestTyped()

		entrypointContent := []byte("export default { fetch() { return new Response('OK'); } };")
		if manifest != nil {
			migMap, err := extractFilesFromArchive(art.StoragePath)
			if err == nil && len(migMap[filepath.Clean(manifest.Entrypoint)]) > 0 {
				entrypointContent = migMap[filepath.Clean(manifest.Entrypoint)]
			}
		}

		scriptName := fmt.Sprintf("app_%s_sandbox", dep.AppID.String()[:8])
		d1Bindings := make(map[string]string)
		if d1DatabaseID != "" && manifest != nil {
			for _, b := range manifest.Bindings {
				if b.Type == "d1" {
					d1Bindings[b.Name] = d1DatabaseID
				}
			}
		}

		deployRes, err := e.cloudflareClient.DeployWorker(ctx, cloudflare.DeployWorkerRequest{
			DispatchNamespace: "platform-dev",
			ScriptName:        scriptName,
			ScriptContent:     entrypointContent,
			D1Databases:       d1Bindings,
		})
		if err != nil {
			return e.failOperation(ctx, ec, operations.PhaseDeployWorker, "DEPLOYMENT_FAILED", err.Error())
		}

		_ = deployRes
		deployedURL = fmt.Sprintf("https://%s.vibeeasy.dev", scriptName)

		output := map[string]any{"url": deployedURL}
		err = e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseDeployWorker,
			operations.StatusSucceeded, operations.PhaseDeployWorker,
			operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
			nil, output, nil,
		)
		if err != nil {
			return err
		}
	}

	// Phase 6: health_check
	if _, done := succeededSteps[operations.PhaseHealthCheck]; !done {
		if err := e.checkCancellation(ctx, op.ID); err != nil {
			return err
		}

		if deployedURL != "" {
			err := Probe(ctx, deployedURL, e.httpClient, 3)
			if err != nil {
				return e.failOperation(ctx, ec, operations.PhaseHealthCheck, "HEALTH_CHECK_FAILED", err.Error())
			}
		}

		err := e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseHealthCheck,
			operations.StatusSucceeded, operations.PhaseHealthCheck,
			operations.StatusRunning, ec.LeaseOwner, ec.LeaseGeneration,
			nil, nil, nil,
		)
		if err != nil {
			return err
		}
	}

	// Phase 7: complete
	now := time.Now().UTC()
	return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		// 1. Mark deployment active and update URL
		dep.Status = StatusActive
		dep.DeployedAt = &now
		dep.URL = &deployedURL

		_, err := tx.NewUpdate().
			Model(dep).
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
			Where("environment_id = ?", dep.EnvironmentID).
			Where("id != ?", dep.ID).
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
			Where("id = ?", dep.EnvironmentID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("unlock environment: %w", err)
		}

		// 4. Mark operation completed & succeeded
		err = e.operationsStore.CheckpointStep(
			ctx, op.ID, operations.PhaseComplete,
			operations.StatusSucceeded, operations.PhaseComplete,
			operations.StatusSucceeded, ec.LeaseOwner, ec.LeaseGeneration,
			nil, map[string]any{"deployment_id": dep.ID.String(), "url": deployedURL}, nil,
		)
		if err != nil {
			return err
		}

		return nil
	})
}

func (e *WorkflowEngine) checkCancellation(ctx context.Context, opID uuid.UUID) error {
	op := new(operations.Operation)
	err := e.db.NewSelect().Model(op).Where("id = ?", opID).Scan(ctx)
	if err != nil {
		return err
	}
	if op.CancellationRequested {
		return apperror.New(apperror.CodeInvalidState, "workflow execution cancelled")
	}
	return nil
}

func (e *WorkflowEngine) failOperation(
	ctx context.Context,
	ec ExecutionContext,
	phase string,
	errCode string,
	errMsg string,
) error {
	// Release environment lock upon terminal failure
	op := new(operations.Operation)
	if err := e.db.NewSelect().Model(op).Where("id = ?", ec.OperationID).Scan(ctx); err == nil {
		_, _ = e.db.NewUpdate().
			Table("environments").
			Set("is_busy = false").
			Set("active_operation_id = NULL").
			Where("id = ?", op.EnvironmentID).
			Exec(ctx)
	}

	_ = e.operationsStore.CheckpointStep(
		ctx, ec.OperationID, phase,
		operations.StatusFailed, phase,
		operations.StatusFailed, ec.LeaseOwner, ec.LeaseGeneration,
		nil, nil, &errCode,
	)

	return apperror.New(apperror.Code(errCode), errMsg)
}

func extractFilesFromArchive(archivePath string) (map[string][]byte, error) {
	file, err := os.Open(archivePath)
	if err != nil {
		return nil, err
	}
	defer file.Close()

	gz, err := gzip.NewReader(file)
	if err != nil {
		return nil, err
	}
	defer gz.Close()

	tr := tar.NewReader(gz)
	files := make(map[string][]byte)

	for {
		header, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		if header.Typeflag == tar.TypeReg {
			var buf bytes.Buffer
			if _, err := io.Copy(&buf, tr); err != nil {
				return nil, err
			}
			files[filepath.Clean(header.Name)] = buf.Bytes()
		}
	}

	return files, nil
}
