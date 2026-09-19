package previews

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/idempotency"
	"github.com/vibeeasy/platform/internal/platform/logging"
	"github.com/vibeeasy/platform/internal/source"
)

type appRecord struct {
	bun.BaseModel `bun:"table:apps,alias:a"`

	ID          uuid.UUID `bun:"id,pk,type:uuid"`
	WorkspaceID uuid.UUID `bun:"workspace_id,type:uuid"`
}

type previewContext struct {
	preview     *Preview
	app         *appRecord
	envID       uuid.UUID
	wspPrefixed string
	prvPrefixed string
}

// Service provides domain operations for managing ephemeral application previews.
type Service struct {
	db        *bun.DB
	store     *Store
	sourceSvc *source.Service
	clock     clock.Clock
	idemStore idempotency.Store
}

// NewService creates a new Service instance.
func NewService(
	db *bun.DB,
	store *Store,
	sourceSvc *source.Service,
	clk clock.Clock,
) *Service {
	if clk == nil {
		clk = clock.New()
	}
	return &Service{
		db:        db,
		store:     store,
		sourceSvc: sourceSvc,
		clock:     clk,
		idemStore: idempotency.NewSQLStore(db),
	}
}

func (s *Service) resolveAppEnvironmentID(ctx context.Context, appID uuid.UUID) (uuid.UUID, error) {
	var envID uuid.UUID
	err := s.db.NewSelect().
		Table("environments").
		Column("id").
		Where("app_id = ?", appID).
		Limit(1).
		Scan(ctx, &envID)
	if err != nil {
		return uuid.Nil, database.Normalize(fmt.Errorf("resolve app environment: %w", err))
	}
	return envID, nil
}

func (s *Service) loadPreviewContext(ctx context.Context, actor identity.Actor, previewID uuid.UUID) (*previewContext, error) {
	prv, err := s.store.GetByID(ctx, previewID)
	if err != nil {
		return nil, err
	}

	app := new(appRecord)
	err = s.db.NewSelect().Model(app).Where("id = ?", prv.AppID).Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("app", id.Format(id.PrefixApp, prv.AppID))
		}
		return nil, database.Normalize(fmt.Errorf("lookup app: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, app.WorkspaceID)
	prvPrefixed := id.Format(id.PrefixPreview, previewID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "preview", prvPrefixed); err != nil {
		return nil, err
	}

	envID, err := s.resolveAppEnvironmentID(ctx, app.ID)
	if err != nil {
		return nil, err
	}

	return &previewContext{
		preview:     prv,
		app:         app,
		envID:       envID,
		wspPrefixed: wspPrefixed,
		prvPrefixed: prvPrefixed,
	}, nil
}

func (s *Service) insertOperationTx(
	ctx context.Context,
	tx bun.Tx,
	actor identity.Actor,
	appID uuid.UUID,
	workspaceID uuid.UUID,
	envID uuid.UUID,
	opType string,
	idempKey string,
) (*operations.Operation, error) {
	opID, err := uuid.NewV7()
	if err != nil {
		return nil, apperror.Internal(err)
	}

	var keyPtr *string
	if idempKey != "" {
		keyPtr = &idempKey
	}

	now := s.clock.Now()
	op := &operations.Operation{
		ID:              opID,
		Type:            opType,
		WorkspaceID:     workspaceID,
		AppID:           appID,
		EnvironmentID:   envID,
		Status:          operations.StatusPending,
		CurrentPhase:    operations.PhaseInitialized,
		IdempotencyKey:  keyPtr,
		RequestedBy:     actor.ID,
		RequestedAt:     now,
		Attempt:         0,
		MaxAttempts:     3,
		WorkflowVersion: 1,
	}

	if _, err := tx.NewInsert().Model(op).Exec(ctx); err != nil {
		return nil, database.Normalize(fmt.Errorf("insert operation: %w", err))
	}

	return op, nil
}

// Start creates a new preview or resumes a stopped preview at an explicitly selected revision.
// Calling Start on an already-active preview returns PREVIEW_CONFLICT.
func (s *Service) Start(
	ctx context.Context,
	actor identity.Actor,
	cmd StartCommand,
) (*operations.Operation, error) {
	app := new(appRecord)
	err := s.db.NewSelect().
		Model(app).
		Where("id = ?", cmd.AppID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("app", id.Format(id.PrefixApp, cmd.AppID))
		}
		return nil, database.Normalize(fmt.Errorf("lookup app: %w", err))
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, app.WorkspaceID)
	appPrefixed := id.Format(id.PrefixApp, cmd.AppID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "app", appPrefixed); err != nil {
		return nil, err
	}

	_, srcWs, err := s.sourceSvc.ValidateRevisionBelongsToApp(ctx, cmd.AppID, cmd.RevisionID)
	if err != nil {
		return nil, err
	}

	envID, err := s.resolveAppEnvironmentID(ctx, cmd.AppID)
	if err != nil {
		return nil, err
	}

	idemParams := idempotency.Params{
		WorkspaceID:      app.WorkspaceID,
		ActorID:          actor.ID,
		Action:           "previews.start",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: appPrefixed,
		Payload: map[string]any{
			"app_id":      cmd.AppID.String(),
			"revision_id": cmd.RevisionID.String(),
		},
	}

	return idempotency.Execute[*operations.Operation](
		ctx,
		s.db,
		s.idemStore,
		s.clock,
		idemParams,
		func(ctx context.Context, tx bun.Tx) (idempotency.Result[*operations.Operation], error) {
			var resZero idempotency.Result[*operations.Operation]

			existing, err := s.store.GetByAppID(ctx, cmd.AppID)
			var previewID uuid.UUID
			var generation int64

			if err == nil && existing != nil {
				if existing.Status != StatusStopped {
					return resZero, apperror.New(
						apperror.CodePreviewConflict,
						"preview is already active; use preview.set_revision to retarget",
					)
				}
				previewID = existing.ID
				newGen, resumeErr := s.store.Resume(ctx, tx, existing.ID, cmd.RevisionID)
				if resumeErr != nil {
					return resZero, resumeErr
				}
				generation = newGen
			} else {
				previewID, err = uuid.NewV7()
				if err != nil {
					return resZero, apperror.Internal(err)
				}
				generation = 1
				prv := &Preview{
					ID:                previewID,
					AppID:             cmd.AppID,
					SourceWorkspaceID: srcWs.ID,
					DesiredRevisionID: &cmd.RevisionID,
					CurrentRevisionID: nil,
					Status:            StatusStarting,
					AccessPolicy:      AccessPolicyPrivate,
					SyncGeneration:    generation,
				}
				if insertErr := s.store.Create(ctx, tx, prv); insertErr != nil {
					return resZero, insertErr
				}
			}

			op, err := s.insertOperationTx(ctx, tx, actor, app.ID, app.WorkspaceID, envID, OperationTypeStart, cmd.IdempotencyKey)
			if err != nil {
				return resZero, err
			}

			reqID := logging.RequestIDFromContext(ctx)
			err = EnqueueOperationEvent(ctx, tx, OperationEventPayload{
				OperationID:      op.ID,
				PreviewID:        previewID,
				Generation:       generation,
				Type:             OperationTypeStart,
				TargetRevisionID: &cmd.RevisionID,
				RequestID:        reqID,
			})
			if err != nil {
				return resZero, err
			}

			return idempotency.Result[*operations.Operation]{
				Value:      op,
				ResultType: "operation",
				ResultID:   op.ID,
			}, nil
		},
	)
}

// Inspect retrieves the live status and diagnostics of a preview session.
func (s *Service) Inspect(
	ctx context.Context,
	actor identity.Actor,
	previewID uuid.UUID,
) (*PreviewResponse, error) {
	pc, err := s.loadPreviewContext(ctx, actor, previewID)
	if err != nil {
		return nil, err
	}
	resp := pc.preview.ToResponse()
	return &resp, nil
}

// InspectByAppID retrieves the active or stopped preview for an application.
func (s *Service) InspectByAppID(
	ctx context.Context,
	actor identity.Actor,
	appID uuid.UUID,
) (*PreviewResponse, error) {
	prv, err := s.store.GetByAppID(ctx, appID)
	if err != nil {
		return nil, err
	}
	return s.Inspect(ctx, actor, prv.ID)
}

// SetRevision explicitly retargets an immutable source revision on a preview session.
func (s *Service) SetRevision(
	ctx context.Context,
	actor identity.Actor,
	cmd SetRevisionCommand,
) (*operations.Operation, error) {
	pc, err := s.loadPreviewContext(ctx, actor, cmd.PreviewID)
	if err != nil {
		return nil, err
	}

	_, _, err = s.sourceSvc.ValidateRevisionBelongsToApp(ctx, pc.app.ID, cmd.RevisionID)
	if err != nil {
		return nil, err
	}

	idemParams := idempotency.Params{
		WorkspaceID:      pc.app.WorkspaceID,
		ActorID:          actor.ID,
		Action:           "previews.set_revision",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: pc.prvPrefixed,
		Payload: map[string]any{
			"preview_id":  cmd.PreviewID.String(),
			"revision_id": cmd.RevisionID.String(),
		},
	}

	return idempotency.Execute[*operations.Operation](
		ctx,
		s.db,
		s.idemStore,
		s.clock,
		idemParams,
		func(ctx context.Context, tx bun.Tx) (idempotency.Result[*operations.Operation], error) {
			var resZero idempotency.Result[*operations.Operation]

			newGen, genErr := s.store.SetTargetRevision(ctx, tx, pc.preview.ID, cmd.RevisionID)
			if genErr != nil {
				return resZero, genErr
			}

			op, err := s.insertOperationTx(ctx, tx, actor, pc.app.ID, pc.app.WorkspaceID, pc.envID, OperationTypeSync, cmd.IdempotencyKey)
			if err != nil {
				return resZero, err
			}

			reqID := logging.RequestIDFromContext(ctx)
			err = EnqueueOperationEvent(ctx, tx, OperationEventPayload{
				OperationID:      op.ID,
				PreviewID:        pc.preview.ID,
				Generation:       newGen,
				Type:             OperationTypeSync,
				TargetRevisionID: &cmd.RevisionID,
				RequestID:        reqID,
			})
			if err != nil {
				return resZero, err
			}

			return idempotency.Result[*operations.Operation]{
				Value:      op,
				ResultType: "operation",
				ResultID:   op.ID,
			}, nil
		},
	)
}

// Reset clears simulated disposable storage state and reapplies schema/bindings.
func (s *Service) Reset(
	ctx context.Context,
	actor identity.Actor,
	cmd ResetCommand,
) (*operations.Operation, error) {
	pc, err := s.loadPreviewContext(ctx, actor, cmd.PreviewID)
	if err != nil {
		return nil, err
	}

	if pc.preview.DesiredRevisionID == nil {
		return nil, apperror.New(apperror.CodeInvalidState, "cannot reset preview with no targeted revision")
	}

	idemParams := idempotency.Params{
		WorkspaceID:      pc.app.WorkspaceID,
		ActorID:          actor.ID,
		Action:           "previews.reset",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: pc.prvPrefixed,
		Payload: map[string]any{
			"preview_id": cmd.PreviewID.String(),
		},
	}

	return idempotency.Execute[*operations.Operation](
		ctx,
		s.db,
		s.idemStore,
		s.clock,
		idemParams,
		func(ctx context.Context, tx bun.Tx) (idempotency.Result[*operations.Operation], error) {
			var resZero idempotency.Result[*operations.Operation]

			newGen, genErr := s.store.IncrementGeneration(ctx, tx, pc.preview.ID, StatusSyncing)
			if genErr != nil {
				return resZero, genErr
			}

			op, err := s.insertOperationTx(ctx, tx, actor, pc.app.ID, pc.app.WorkspaceID, pc.envID, OperationTypeReset, cmd.IdempotencyKey)
			if err != nil {
				return resZero, err
			}

			reqID := logging.RequestIDFromContext(ctx)
			err = EnqueueOperationEvent(ctx, tx, OperationEventPayload{
				OperationID:      op.ID,
				PreviewID:        pc.preview.ID,
				Generation:       newGen,
				Type:             OperationTypeReset,
				TargetRevisionID: pc.preview.DesiredRevisionID,
				RequestID:        reqID,
			})
			if err != nil {
				return resZero, err
			}

			return idempotency.Result[*operations.Operation]{
				Value:      op,
				ResultType: "operation",
				ResultID:   op.ID,
			}, nil
		},
	)
}

// Restart recycles active preview compute while preserving state and targeted revision.
func (s *Service) Restart(
	ctx context.Context,
	actor identity.Actor,
	cmd RestartCommand,
) (*operations.Operation, error) {
	pc, err := s.loadPreviewContext(ctx, actor, cmd.PreviewID)
	if err != nil {
		return nil, err
	}

	if pc.preview.Status == StatusStopped {
		return nil, apperror.New(
			apperror.CodePreviewConflict,
			"cannot restart stopped preview; use preview.start to resume",
		).WithDetails(map[string]any{
			"status": pc.preview.Status,
			"id":     pc.prvPrefixed,
		})
	}

	idemParams := idempotency.Params{
		WorkspaceID:      pc.app.WorkspaceID,
		ActorID:          actor.ID,
		Action:           "previews.restart",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: pc.prvPrefixed,
		Payload: map[string]any{
			"preview_id": cmd.PreviewID.String(),
		},
	}

	return idempotency.Execute[*operations.Operation](
		ctx,
		s.db,
		s.idemStore,
		s.clock,
		idemParams,
		func(ctx context.Context, tx bun.Tx) (idempotency.Result[*operations.Operation], error) {
			var resZero idempotency.Result[*operations.Operation]

			newGen, genErr := s.store.IncrementGeneration(ctx, tx, pc.preview.ID, StatusStarting)
			if genErr != nil {
				return resZero, genErr
			}

			op, err := s.insertOperationTx(ctx, tx, actor, pc.app.ID, pc.app.WorkspaceID, pc.envID, OperationTypeRestart, cmd.IdempotencyKey)
			if err != nil {
				return resZero, err
			}

			reqID := logging.RequestIDFromContext(ctx)
			err = EnqueueOperationEvent(ctx, tx, OperationEventPayload{
				OperationID: op.ID,
				PreviewID:   pc.preview.ID,
				Generation:  newGen,
				Type:        OperationTypeRestart,
				RequestID:   reqID,
			})
			if err != nil {
				return resZero, err
			}

			return idempotency.Result[*operations.Operation]{
				Value:      op,
				ResultType: "operation",
				ResultID:   op.ID,
			}, nil
		},
	)
}

// Stop halts active compute and releases preview runtime resources.
func (s *Service) Stop(
	ctx context.Context,
	actor identity.Actor,
	cmd StopCommand,
) (*operations.Operation, error) {
	pc, err := s.loadPreviewContext(ctx, actor, cmd.PreviewID)
	if err != nil {
		return nil, err
	}

	idemParams := idempotency.Params{
		WorkspaceID:      pc.app.WorkspaceID,
		ActorID:          actor.ID,
		Action:           "previews.stop",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: pc.prvPrefixed,
		Payload: map[string]any{
			"preview_id": cmd.PreviewID.String(),
		},
	}

	return idempotency.Execute[*operations.Operation](
		ctx,
		s.db,
		s.idemStore,
		s.clock,
		idemParams,
		func(ctx context.Context, tx bun.Tx) (idempotency.Result[*operations.Operation], error) {
			var resZero idempotency.Result[*operations.Operation]

			newGen, genErr := s.store.IncrementGeneration(ctx, tx, pc.preview.ID, StatusStopping)
			if genErr != nil {
				return resZero, genErr
			}

			op, err := s.insertOperationTx(ctx, tx, actor, pc.app.ID, pc.app.WorkspaceID, pc.envID, OperationTypeStop, cmd.IdempotencyKey)
			if err != nil {
				return resZero, err
			}

			reqID := logging.RequestIDFromContext(ctx)
			err = EnqueueOperationEvent(ctx, tx, OperationEventPayload{
				OperationID: op.ID,
				PreviewID:   pc.preview.ID,
				Generation:  newGen,
				Type:        OperationTypeStop,
				RequestID:   reqID,
			})
			if err != nil {
				return resZero, err
			}

			return idempotency.Result[*operations.Operation]{
				Value:      op,
				ResultType: "operation",
				ResultID:   op.ID,
			}, nil
		},
	)
}
