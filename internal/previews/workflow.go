package previews

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/source"
)

// WorkflowEngine coordinates durable multi-step workflows for preview lifecycle operations.
type WorkflowEngine struct {
	db              *bun.DB
	store           *Store
	operationsStore *operations.Store
	sourceSvc       *source.Service
	runtime         PreviewRuntime
}

// NewWorkflowEngine creates a new WorkflowEngine instance.
func NewWorkflowEngine(
	db *bun.DB,
	store *Store,
	operationsStore *operations.Store,
	sourceSvc *source.Service,
	runtime PreviewRuntime,
) *WorkflowEngine {
	return &WorkflowEngine{
		db:              db,
		store:           store,
		operationsStore: operationsStore,
		sourceSvc:       sourceSvc,
		runtime:         runtime,
	}
}

// ExecuteStart runs the start_preview workflow.
func (e *WorkflowEngine) ExecuteStart(
	ctx context.Context,
	opID uuid.UUID,
	payload map[string]any,
	leaseOwner string,
	leaseGen int,
) error {
	ev, err := ParseOperationPayload(payload)
	if err != nil {
		return err
	}
	if ev.TargetRevisionID == nil {
		return errors.New("target_revision_id is required for start_preview")
	}
	prvID := ev.PreviewID
	targetRevID := *ev.TargetRevisionID
	gen := ev.Generation

	prv, err := e.store.GetByID(ctx, prvID)
	if err != nil {
		return err
	}

	files, modes, err := e.sourceSvc.ReadRevisionFilesWithModes(ctx, prv.AppID, targetRevID)
	if err != nil {
		return e.failOperation(ctx, opID, prvID, gen, "materialize_source", apperror.CodeInternal, fmt.Sprintf("materialize files: %v", err), leaseOwner, leaseGen)
	}

	url, err := e.runtime.Start(ctx, StartRequest{
		PreviewID:        prvID,
		AppID:            prv.AppID,
		TargetRevisionID: targetRevID,
		Generation:       gen,
		Files:            files,
		Modes:            modes,
	})
	if err != nil {
		return e.handleRuntimeFailure(ctx, err, opID, prvID, gen, &targetRevID, "start_runtime", leaseOwner, leaseGen)
	}

	var fallbackURL *string
	if url != "" {
		fallbackURL = &url
	} else if prv.URL != nil {
		fallbackURL = prv.URL
	}

	return e.checkpointReadyTx(ctx, opID, prvID, targetRevID, gen, fallbackURL, leaseOwner, leaseGen)
}

// ExecuteSync runs the sync_preview workflow.
func (e *WorkflowEngine) ExecuteSync(
	ctx context.Context,
	opID uuid.UUID,
	payload map[string]any,
	leaseOwner string,
	leaseGen int,
) error {
	ev, err := ParseOperationPayload(payload)
	if err != nil {
		return err
	}
	if ev.TargetRevisionID == nil {
		return errors.New("target_revision_id is required for sync_preview")
	}
	prvID := ev.PreviewID
	targetRevID := *ev.TargetRevisionID
	gen := ev.Generation

	prv, err := e.store.GetByID(ctx, prvID)
	if err != nil {
		return err
	}

	files, modes, err := e.sourceSvc.ReadRevisionFilesWithModes(ctx, prv.AppID, targetRevID)
	if err != nil {
		return e.failOperation(ctx, opID, prvID, gen, "materialize_source", apperror.CodeInternal, fmt.Sprintf("materialize files: %v", err), leaseOwner, leaseGen)
	}

	err = e.runtime.SyncRevision(ctx, SyncRevisionRequest{
		PreviewID:          prvID,
		TargetRevisionID:   targetRevID,
		ExpectedRevisionID: prv.CurrentRevisionID,
		Generation:         gen,
		Files:              files,
		Modes:              modes,
	})
	if err != nil {
		return e.handleRuntimeFailure(ctx, err, opID, prvID, gen, &targetRevID, "sync_runtime", leaseOwner, leaseGen)
	}

	return e.checkpointReadyTx(ctx, opID, prvID, targetRevID, gen, prv.URL, leaseOwner, leaseGen)
}

// ExecuteReset runs the reset_preview workflow.
func (e *WorkflowEngine) ExecuteReset(
	ctx context.Context,
	opID uuid.UUID,
	payload map[string]any,
	leaseOwner string,
	leaseGen int,
) error {
	ev, err := ParseOperationPayload(payload)
	if err != nil {
		return err
	}
	if ev.TargetRevisionID == nil {
		return errors.New("target_revision_id is required for reset_preview")
	}
	prvID := ev.PreviewID
	targetRevID := *ev.TargetRevisionID
	gen := ev.Generation

	prv, err := e.store.GetByID(ctx, prvID)
	if err != nil {
		return err
	}

	files, modes, err := e.sourceSvc.ReadRevisionFilesWithModes(ctx, prv.AppID, targetRevID)
	if err != nil {
		return e.failOperation(ctx, opID, prvID, gen, "materialize_source", apperror.CodeInternal, fmt.Sprintf("materialize files: %v", err), leaseOwner, leaseGen)
	}

	err = e.runtime.Reset(ctx, ResetRequest{
		PreviewID:        prvID,
		TargetRevisionID: targetRevID,
		Generation:       gen,
		Files:            files,
		Modes:            modes,
	})
	if err != nil {
		return e.handleRuntimeFailure(ctx, err, opID, prvID, gen, &targetRevID, "reset_runtime", leaseOwner, leaseGen)
	}

	return e.checkpointReadyTx(ctx, opID, prvID, targetRevID, gen, prv.URL, leaseOwner, leaseGen)
}

// ExecuteRestart runs the restart_preview workflow.
func (e *WorkflowEngine) ExecuteRestart(
	ctx context.Context,
	opID uuid.UUID,
	payload map[string]any,
	leaseOwner string,
	leaseGen int,
) error {
	ev, err := ParseOperationPayload(payload)
	if err != nil {
		return err
	}
	prvID := ev.PreviewID
	gen := ev.Generation

	prv, err := e.store.GetByID(ctx, prvID)
	if err != nil {
		return err
	}

	var files map[string][]byte
	var modes map[string]string
	var revision uuid.UUID
	if prv.CurrentRevisionID != nil {
		revision = *prv.CurrentRevisionID
		files, modes, err = e.sourceSvc.ReadRevisionFilesWithModes(ctx, prv.AppID, revision)
		if err != nil {
			return err
		}
	}
	err = e.runtime.Restart(ctx, RestartRequest{
		TargetRevisionID: revision,
		Files:            files,
		Modes:            modes,
		PreviewID:        prvID,
		Generation:       gen,
	})
	if err != nil {
		return e.handleRuntimeFailure(ctx, err, opID, prvID, gen, prv.CurrentRevisionID, "restart_runtime", leaseOwner, leaseGen)
	}

	return e.checkpointRestartedTx(ctx, opID, prvID, gen, prv.URL, leaseOwner, leaseGen)
}

// ExecuteStop runs the stop_preview workflow.
func (e *WorkflowEngine) ExecuteStop(
	ctx context.Context,
	opID uuid.UUID,
	payload map[string]any,
	leaseOwner string,
	leaseGen int,
) error {
	ev, err := ParseOperationPayload(payload)
	if err != nil {
		return err
	}
	prvID := ev.PreviewID
	gen := ev.Generation

	err = e.runtime.Stop(ctx, StopRequest{
		PreviewID:  prvID,
		Generation: gen,
	})
	if err != nil {
		return e.handleRuntimeFailure(ctx, err, opID, prvID, gen, nil, "stop_runtime", leaseOwner, leaseGen)
	}

	return e.checkpointStoppedTx(ctx, opID, prvID, gen, leaseOwner, leaseGen)
}

func (e *WorkflowEngine) checkpointReadyTx(
	ctx context.Context,
	opID uuid.UUID,
	prvID uuid.UUID,
	targetRevID uuid.UUID,
	gen int64,
	fallbackURL *string,
	leaseOwner string,
	leaseGen int,
) error {
	rState, _ := e.runtime.Inspect(ctx, prvID)
	url := rState.URL
	if url == "" && fallbackURL != nil {
		url = *fallbackURL
	}

	return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		updated, err := e.store.CheckpointReady(ctx, tx, prvID, targetRevID, gen, url)
		if err != nil {
			return err
		}

		return e.operationsStore.CheckpointStepTx(
			ctx, tx, opID, "ready",
			operations.StatusSucceeded, "complete",
			operations.StatusSucceeded, leaseOwner, leaseGen,
			nil, map[string]any{"superseded": !updated, "url": url}, nil, nil,
		)
	})
}

func (e *WorkflowEngine) checkpointRestartedTx(
	ctx context.Context,
	opID uuid.UUID,
	prvID uuid.UUID,
	gen int64,
	fallbackURL *string,
	leaseOwner string,
	leaseGen int,
) error {
	rState, _ := e.runtime.Inspect(ctx, prvID)
	url := rState.URL
	if url == "" && fallbackURL != nil {
		url = *fallbackURL
	}

	return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		updated, err := e.store.CheckpointRestarted(ctx, tx, prvID, gen, url)
		if err != nil {
			return err
		}

		return e.operationsStore.CheckpointStepTx(
			ctx, tx, opID, "restart",
			operations.StatusSucceeded, "complete",
			operations.StatusSucceeded, leaseOwner, leaseGen,
			nil, map[string]any{"superseded": !updated, "url": url}, nil, nil,
		)
	})
}

func (e *WorkflowEngine) checkpointStoppedTx(
	ctx context.Context,
	opID uuid.UUID,
	prvID uuid.UUID,
	gen int64,
	leaseOwner string,
	leaseGen int,
) error {
	return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		updated, err := e.store.CheckpointStopped(ctx, tx, prvID, gen)
		if err != nil {
			return err
		}

		return e.operationsStore.CheckpointStepTx(
			ctx, tx, opID, "stopped",
			operations.StatusSucceeded, "complete",
			operations.StatusSucceeded, leaseOwner, leaseGen,
			nil, map[string]any{"superseded": !updated}, nil, nil,
		)
	})
}

func (e *WorkflowEngine) checkpointCancelledTx(
	ctx context.Context,
	opID uuid.UUID,
	stepName string,
	leaseOwner string,
	leaseGen int,
) error {
	return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		return e.operationsStore.CheckpointStepTx(
			ctx, tx, opID, stepName,
			operations.StatusCancelled, "cancelled",
			operations.StatusCancelled, leaseOwner, leaseGen,
			nil, map[string]any{"superseded": true}, nil, nil,
		)
	})
}

func (e *WorkflowEngine) failOperation(
	ctx context.Context,
	opID uuid.UUID,
	previewID uuid.UUID,
	generation int64,
	stepName string,
	errCode apperror.Code,
	errMsg string,
	leaseOwner string,
	leaseGen int,
) error {
	errStr := string(errCode)
	_ = database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
		_, _ = e.store.CheckpointError(ctx, tx, previewID, generation, errStr)

		return e.operationsStore.CheckpointStepTx(
			ctx, tx, opID, stepName,
			operations.StatusFailed, "failed",
			operations.StatusFailed, leaseOwner, leaseGen,
			nil, nil, &errStr, &errMsg,
		)
	})

	return apperror.New(errCode, errMsg)
}

// runtimeRecovery is implemented by normalized provider errors, never SDK errors.
type runtimeRecovery interface {
	NeedsReconciliation() bool
	SafeToRetry() bool
}

func (e *WorkflowEngine) handleRuntimeFailure(ctx context.Context, cause error,
	opID, prvID uuid.UUID, gen int64, revision *uuid.UUID, phase, owner string, leaseGen int) error {
	if errors.Is(cause, ErrStaleGeneration) {
		return e.checkpointCancelledTx(ctx, opID, phase, owner, leaseGen)
	}
	var recovery runtimeRecovery
	if errors.As(cause, &recovery) {
		if recovery.NeedsReconciliation() {
			state, err := e.runtime.Inspect(ctx, prvID)
			if err != nil {
				return fmt.Errorf("inspect interrupted preview: %w", err)
			}
			if state.AcceptedGeneration > gen {
				return e.checkpointCancelledTx(ctx, opID, phase, owner, leaseGen)
			}
			if state.AcceptedGeneration == gen {
				if phase == "stop_runtime" && state.Status == StatusStopped {
					return e.checkpointStoppedTx(ctx, opID, prvID, gen, owner, leaseGen)
				}
				if state.Status == StatusReady && revision != nil && state.CurrentRevisionID != nil && *revision == *state.CurrentRevisionID {
					if phase == "restart_runtime" {
						return e.checkpointRestartedTx(ctx, opID, prvID, gen, &state.URL, owner, leaseGen)
					}
					return e.checkpointReadyTx(ctx, opID, prvID, *revision, gen, &state.URL, owner, leaseGen)
				}
			}
			// Leave the operation running. Queue redelivery / expired-lease recovery
			// replays the identical generation against the bridge's durable checkpoint.
			return fmt.Errorf("preview requires reconciliation: %w", cause)
		}
		if recovery.SafeToRetry() {
			return cause
		}
	}
	return e.failOperation(ctx, opID, prvID, gen, phase, apperror.CodeInternal,
		"Preview execution failed.", owner, leaseGen)
}
