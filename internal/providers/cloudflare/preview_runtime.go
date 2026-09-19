package cloudflare

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/previews"
	"github.com/vibeeasy/platform/internal/source"
)

// PreviewRuntime implements previews.PreviewRuntime against Cloudflare Sandbox via Sandbox Bridge.
type PreviewRuntime struct {
	client *BridgeClient
	logger *slog.Logger
}

// NewPreviewRuntime creates a new Cloudflare Sandbox preview runtime adapter.
func NewPreviewRuntime(client *BridgeClient, logger *slog.Logger) *PreviewRuntime {
	if logger == nil {
		logger = slog.Default()
	}
	return &PreviewRuntime{
		client: client,
		logger: logger,
	}
}

// Start starts or resumes a preview runtime session.
func (r *PreviewRuntime) Start(ctx context.Context, req previews.StartRequest) (string, error) {
	snap, err := source.CreateRevisionSnapshot(req.TargetRevisionID, req.Files, req.Modes)
	if err != nil {
		return "", fmt.Errorf("create snapshot archive: %w", err)
	}

	resp, err := r.client.Start(
		ctx,
		req.PreviewID,
		req.AppID,
		req.TargetRevisionID,
		req.Generation,
		snap.Archive,
		snap.Digest,
	)
	if err != nil {
		return "", err
	}

	return resp.URL, nil
}

// Inspect queries the current runtime state.
func (r *PreviewRuntime) Inspect(ctx context.Context, previewID uuid.UUID) (previews.RuntimeState, error) {
	resp, err := r.client.Inspect(ctx, previewID)
	if err != nil {
		return previews.RuntimeState{}, err
	}

	var currentRevID *uuid.UUID
	if resp.CurrentRevisionID != nil && *resp.CurrentRevisionID != "" {
		if parsed, err := uuid.Parse(*resp.CurrentRevisionID); err == nil {
			currentRevID = &parsed
		}
	}

	return previews.RuntimeState{
		Status:             resp.Status,
		CurrentRevisionID:  currentRevID,
		URL:                resp.URL,
		ErrorCode:          resp.ErrorCode,
		AcceptedGeneration: resp.AcceptedGeneration,
	}, nil
}

// SyncRevision synchronizes a running preview to a new target revision snapshot.
func (r *PreviewRuntime) SyncRevision(ctx context.Context, req previews.SyncRevisionRequest) error {
	snap, err := source.CreateRevisionSnapshot(req.TargetRevisionID, req.Files, req.Modes)
	if err != nil {
		return fmt.Errorf("create snapshot archive: %w", err)
	}

	_, err = r.client.Sync(
		ctx,
		req.PreviewID,
		req.TargetRevisionID,
		req.ExpectedRevisionID,
		req.Generation,
		snap.Archive,
		snap.Digest,
	)
	return err
}

// Reset wipes disposable resources, reapplies migrations, and restarts application.
func (r *PreviewRuntime) Reset(ctx context.Context, req previews.ResetRequest) error {
	snap, err := source.CreateRevisionSnapshot(req.TargetRevisionID, req.Files, req.Modes)
	if err != nil {
		return fmt.Errorf("create snapshot archive: %w", err)
	}

	_, err = r.client.Reset(
		ctx,
		req.PreviewID,
		req.TargetRevisionID,
		req.Generation,
		snap.Archive,
		snap.Digest,
	)
	return err
}

// Restart recycles the active preview process without modifying data or revision.
func (r *PreviewRuntime) Restart(ctx context.Context, req previews.RestartRequest) error {
	var snapshot *source.RevisionSnapshot
	var err error
	if req.Files != nil {
		snapshot, err = source.CreateRevisionSnapshot(req.TargetRevisionID, req.Files, req.Modes)
		if err != nil {
			return err
		}
	}
	_, err = r.client.Restart(ctx, req.PreviewID, req.Generation, snapshot)
	return err
}

// Stop terminates and releases preview compute resources.
func (r *PreviewRuntime) Stop(ctx context.Context, req previews.StopRequest) error {
	_, err := r.client.Stop(ctx, req.PreviewID, req.Generation)
	return err
}

// Logs returns process stdout/stderr logs from the preview runtime.
func (r *PreviewRuntime) Logs(ctx context.Context, previewID uuid.UUID) ([]string, error) {
	return r.client.Logs(ctx, previewID)
}
