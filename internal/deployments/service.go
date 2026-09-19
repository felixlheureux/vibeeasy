package deployments

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/artifacts"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/idempotency"
)

// DeploySandboxCommand contains parameters to initiate a sandbox deployment.
type DeploySandboxCommand struct {
	EnvironmentID  uuid.UUID `json:"environment_id"`
	ArtifactID     uuid.UUID `json:"artifact_id"`
	IdempotencyKey string    `json:"idempotency_key"`
}

// DeployResult contains the newly created operation and deployment responses.
type DeployResult struct {
	Operation  operations.OperationResponse `json:"operation"`
	Deployment DeploymentResponse           `json:"deployment"`
}

type envRecord struct {
	bun.BaseModel `bun:"table:environments,alias:e"`

	ID                uuid.UUID  `bun:"id,pk,type:uuid"`
	AppID             uuid.UUID  `bun:"app_id,type:uuid"`
	Name              string     `bun:"name"`
	IsBusy            bool       `bun:"is_busy"`
	ActiveOperationID *uuid.UUID `bun:"active_operation_id,type:uuid"`
}

type appRecord struct {
	bun.BaseModel `bun:"table:apps,alias:a"`

	ID          uuid.UUID `bun:"id,pk,type:uuid"`
	WorkspaceID uuid.UUID `bun:"workspace_id,type:uuid"`
}

// Service coordinates deployments and workflow creation.
type Service struct {
	db              *bun.DB
	artifactsStore  *artifacts.Service
	operationsStore *operations.Store
	clock           clock.Clock
	idemStore       idempotency.Store
}

// NewService constructs a deployments Service.
func NewService(
	db *bun.DB,
	artifactsStore *artifacts.Service,
	operationsStore *operations.Store,
	clk clock.Clock,
) *Service {
	return &Service{
		db:              db,
		artifactsStore:  artifactsStore,
		operationsStore: operationsStore,
		clock:           clk,
		idemStore:       idempotency.NewSQLStore(db),
	}
}

// DeploySandbox initiates a sandbox deployment workflow guarded by environment mutex and idempotency.
func (s *Service) DeploySandbox(
	ctx context.Context,
	actor identity.Actor,
	cmd DeploySandboxCommand,
) (DeployResult, error) {
	var zero DeployResult

	// 1. Resolve environment
	env := new(envRecord)
	err := s.db.NewSelect().
		Model(env).
		Where("id = ?", cmd.EnvironmentID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return zero, apperror.NotFound("environment", id.Format(id.PrefixEnvironment, cmd.EnvironmentID))
		}
		return zero, database.Normalize(fmt.Errorf("lookup environment: %w", err))
	}

	// 2. Resolve parent app and authorize
	app := new(appRecord)
	err = s.db.NewSelect().
		Model(app).
		Where("id = ?", env.AppID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return zero, apperror.NotFound("app", id.Format(id.PrefixApp, env.AppID))
		}
		return zero, database.Normalize(fmt.Errorf("lookup app: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, app.WorkspaceID)
	envPrefixed := id.Format(id.PrefixEnvironment, env.ID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "environment", envPrefixed); err != nil {
		return zero, err
	}

	// 3. Verify artifact readiness and ownership
	var art *artifacts.Artifact
	if cmd.ArtifactID == uuid.Nil {
		arts, err := s.artifactsStore.ListByApp(ctx, actor, app.ID)
		if err != nil {
			return zero, err
		}
		for i := range arts {
			if arts[i].Status == artifacts.StatusReady {
				art = &arts[i]
				cmd.ArtifactID = art.ID
				break
			}
		}
		if art == nil {
			return zero, apperror.New(apperror.CodeArtifactNotFound, "no ready artifacts found for deployment")
		}
	} else {
		art, err = s.artifactsStore.Get(ctx, actor, cmd.ArtifactID)
		if err != nil {
			return zero, err
		}
	}
	if art.Status != artifacts.StatusReady {
		return zero, apperror.New(apperror.CodeArtifactNotReady, "artifact is not ready for deployment")
	}
	if art.AppID != app.ID {
		return zero, apperror.New(apperror.CodeValidationFailed, "artifact does not belong to this application")
	}

	// 4. Idempotency coordination
	idemParams := idempotency.Params{
		WorkspaceID:      app.WorkspaceID,
		ActorID:          actor.ID,
		Action:           "deployments.create",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: id.Format(id.PrefixEnvironment, env.ID),
		Payload: map[string]any{
			"environment_id": cmd.EnvironmentID.String(),
			"artifact_id":    cmd.ArtifactID.String(),
		},
	}

	return idempotency.Execute[DeployResult](
		ctx,
		s.db,
		s.idemStore,
		s.clock,
		idemParams,
		func(ctx context.Context, tx bun.Tx) (idempotency.Result[DeployResult], error) {
			var resZero idempotency.Result[DeployResult]

			// Pre-allocate IDs
			opID, err := uuid.NewV7()
			if err != nil {
				return resZero, apperror.Internal(err)
			}
			depID, err := uuid.NewV7()
			if err != nil {
				return resZero, apperror.Internal(err)
			}

			// Atomic mutex lock on environment
			res, err := tx.NewUpdate().
				Model((*envRecord)(nil)).
				Set("is_busy = true").
				Set("active_operation_id = ?", opID).
				Where("id = ? AND is_busy = false", env.ID).
				Exec(ctx)
			if err != nil {
				return resZero, database.Normalize(fmt.Errorf("lock environment: %w", err))
			}

			rowsAffected, err := res.RowsAffected()
			if err != nil {
				return resZero, apperror.Internal(err)
			}

			if rowsAffected == 0 {
				// Environment is already busy
				currentEnv := new(envRecord)
				_ = tx.NewSelect().Model(currentEnv).Where("id = ?", env.ID).Scan(ctx)

				details := map[string]any{
					"environment_id": id.Format(id.PrefixEnvironment, env.ID),
				}
				if currentEnv.ActiveOperationID != nil {
					details["active_operation_id"] = id.Format(id.PrefixOperation, *currentEnv.ActiveOperationID)
				}

				return resZero, apperror.New(
					apperror.CodeEnvironmentBusy,
					"A deployment is already running.",
				).WithDetails(details)
			}

			now := time.Now().UTC()

			// Create pending deployment
			dep := &Deployment{
				ID:            depID,
				WorkspaceID:   app.WorkspaceID,
				AppID:         app.ID,
				EnvironmentID: env.ID,
				ArtifactID:    art.ID,
				Status:        StatusPending,
				CreatedAt:     now,
			}
			_, err = tx.NewInsert().Model(dep).Exec(ctx)
			if err != nil {
				return resZero, database.Normalize(fmt.Errorf("insert deployment: %w", err))
			}

			// Create pending operation
			var keyPtr *string
			if cmd.IdempotencyKey != "" {
				keyPtr = &cmd.IdempotencyKey
			}
			op := &operations.Operation{
				ID:              opID,
				Type:            operations.TypeDeploySandbox,
				WorkspaceID:     app.WorkspaceID,
				AppID:           app.ID,
				EnvironmentID:   env.ID,
				Status:          operations.StatusPending,
				CurrentPhase:    operations.PhaseInitialized,
				IdempotencyKey:  keyPtr,
				RequestedBy:     actor.ID,
				RequestedAt:     now,
				Attempt:         0,
				MaxAttempts:     5,
				WorkflowVersion: 1,
				Input: map[string]any{
					"deployment_id": depID.String(),
				},
			}
			_, err = tx.NewInsert().Model(op).Exec(ctx)
			if err != nil {
				return resZero, database.Normalize(fmt.Errorf("insert operation: %w", err))
			}

			// Write transactional outbox event
			err = EnqueueOperationEvent(ctx, tx, opID)
			if err != nil {
				return resZero, err
			}

			resultVal := DeployResult{
				Operation:  op.ToResponse(),
				Deployment: dep.ToResponse(),
			}

			return idempotency.Result[DeployResult]{
				Value:      resultVal,
				ResultType: "deployment",
				ResultID:   depID,
			}, nil
		},
	)
}

// Get retrieves a deployment by ID and verifies caller workspace authorization.
func (s *Service) Get(ctx context.Context, actor identity.Actor, depID uuid.UUID) (*Deployment, error) {
	dep := new(Deployment)
	err := s.db.NewSelect().
		Model(dep).
		Where("id = ?", depID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("deployment", id.Format(id.PrefixDeployment, depID))
		}
		return nil, database.Normalize(fmt.Errorf("get deployment: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, dep.WorkspaceID)
	depPrefixed := id.Format(id.PrefixDeployment, depID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "deployment", depPrefixed); err != nil {
		return nil, err
	}

	return dep, nil
}
