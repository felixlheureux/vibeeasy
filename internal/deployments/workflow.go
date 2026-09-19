package deployments

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"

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

// Execute runs the sandbox deployment workflow through all 7 modular phases with checkpoint resumption.
func (e *WorkflowEngine) Execute(ctx context.Context, ec ExecutionContext) error {
	state, err := e.loadWorkflowState(ctx, ec)
	if err != nil {
		return err
	}

	phases := []func(context.Context, ExecutionContext, *workflowState) error{
		e.phaseValidateArtifact,
		e.phaseEnsureDatabase,
		e.phaseMigrate,
		e.phaseUploadAssets,
		e.phaseDeployWorker,
		e.phaseHealthcheck,
		e.phaseActivateDeployment,
	}

	for _, phase := range phases {
		if err := phase(ctx, ec, state); err != nil {
			return err
		}
	}

	return nil
}

func (e *WorkflowEngine) loadWorkflowState(ctx context.Context, ec ExecutionContext) (*workflowState, error) {
	op := new(operations.Operation)
	err := e.db.NewSelect().Model(op).Where("id = ?", ec.OperationID).Scan(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("load operation: %w", err))
	}

	dep := new(Deployment)
	err = e.db.NewSelect().Model(dep).Where("id = ?", ec.DeploymentID).Scan(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("load deployment: %w", err))
	}

	art := new(artifacts.Artifact)
	err = e.db.NewSelect().Model(art).Where("id = ?", dep.ArtifactID).Scan(ctx)
	if err != nil {
		return nil, database.Normalize(fmt.Errorf("load artifact: %w", err))
	}

	manifest, _ := art.ManifestTyped()

	stepRecords, err := e.operationsStore.GetStepRecords(ctx, ec.OperationID)
	if err != nil {
		return nil, fmt.Errorf("load step checkpoints: %w", err)
	}

	succeededSteps := make(map[string]operations.OperationStep)
	for _, step := range stepRecords {
		if step.Status == operations.StatusSucceeded {
			succeededSteps[step.Name] = step
		}
	}

	state := &workflowState{
		op:             op,
		dep:            dep,
		art:            art,
		manifest:       manifest,
		succeededSteps: succeededSteps,
	}

	if step, ok := succeededSteps[operations.PhaseEnsureDatabase]; ok {
		if id, ok := step.Output["d1_database_id"].(string); ok {
			state.d1DatabaseID = id
		}
	}
	if step, ok := succeededSteps[operations.PhaseUploadAssets]; ok {
		if jwt, ok := step.Output["jwt"].(string); ok {
			state.assetsJWT = jwt
		}
	}
	if step, ok := succeededSteps[operations.PhaseDeployWorker]; ok {
		if u, ok := step.Output["url"].(string); ok {
			state.deployedURL = u
		}
	}

	return state, nil
}

func (e *WorkflowEngine) checkCancellation(ctx context.Context, ec ExecutionContext, phase string) error {
	op := new(operations.Operation)
	err := e.db.NewSelect().Model(op).Where("id = ?", ec.OperationID).Scan(ctx)
	if err != nil {
		return err
	}
	if op.CancellationRequested {
		_ = database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
			// 1. Mark deployment cancelled
			_, _ = tx.NewUpdate().
				Model((*Deployment)(nil)).
				Set("status = ?", StatusFailed).
				Where("id = ?", ec.DeploymentID).
				Exec(ctx)

			// 2. Fenced checkpoint step as cancelled
			cancelCode := "CANCELLED"
			err := e.operationsStore.CheckpointStepTx(
				ctx, tx, ec.OperationID, phase,
				operations.StatusCancelled, phase,
				operations.StatusCancelled, ec.LeaseOwner, ec.LeaseGeneration,
				nil, nil, &cancelCode, nil,
			)
			if err != nil {
				return err
			}

			// 3. Unlock environment if we hold the valid lease
			_, _ = tx.NewUpdate().
				Table("environments").
				Set("is_busy = false").
				Set("active_operation_id = NULL").
				Where("id = ?", op.EnvironmentID).
				Exec(ctx)

			return nil
		})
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
	var provErr *cloudflare.ProviderError
	if errors.As(fmt.Errorf("%s", errMsg), &provErr) || (provErr != nil && provErr.Outcome == cloudflare.OutcomeNeedsReconcile) {
		// If Cloudflare mutation timed out or requires reconciliation, freeze operation in waiting status
		// and DO NOT clear environment is_busy lock to prevent races.
		reason := "needs_reconciliation"
		_ = database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
			_, _ = tx.NewUpdate().
				Model((*operations.Operation)(nil)).
				Set("status = ?", operations.StatusWaiting).
				Set("waiting_reason = ?", reason).
				Set("error_code = ?", errCode).
				Set("error_message = ?", errMsg).
				Where("id = ?", ec.OperationID).
				Where("lease_owner = ?", ec.LeaseOwner).
				Where("lease_generation = ?", ec.LeaseGeneration).
				Exec(ctx)
			return nil
		})
		return apperror.New(apperror.CodeProviderUnavailable, errMsg)
	}

	_ = database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		// 1. Mark deployment failed
		_, _ = tx.NewUpdate().
			Model((*Deployment)(nil)).
			Set("status = ?", StatusFailed).
			Where("id = ?", ec.DeploymentID).
			Exec(ctx)

		// 2. Atomically checkpoint failure step gated on lease_generation and lease_owner
		err := e.operationsStore.CheckpointStepTx(
			ctx, tx, ec.OperationID, phase,
			operations.StatusFailed, phase,
			operations.StatusFailed, ec.LeaseOwner, ec.LeaseGeneration,
			nil, nil, &errCode, &errMsg,
		)
		if err != nil {
			// Fenced out by newer generation or lease owner mismatch
			return err
		}

		// 3. Only release environment lock if we were NOT fenced out
		op := new(operations.Operation)
		if err := tx.NewSelect().Model(op).Where("id = ?", ec.OperationID).Scan(ctx); err == nil {
			_, _ = tx.NewUpdate().
				Table("environments").
				Set("is_busy = false").
				Set("active_operation_id = NULL").
				Where("id = ?", op.EnvironmentID).
				Exec(ctx)
		}

		return nil
	})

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
