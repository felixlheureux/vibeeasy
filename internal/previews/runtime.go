package previews

import (
	"context"

	"github.com/google/uuid"
)

// StartRequest encapsulates parameters to start or resume a preview runtime session.
type StartRequest struct {
	PreviewID        uuid.UUID
	AppID            uuid.UUID
	TargetRevisionID uuid.UUID
	Generation       int64
	Files            map[string][]byte
	Modes            map[string]string
}

// SyncRevisionRequest encapsulates parameters to synchronize a running preview to a new target revision.
type SyncRevisionRequest struct {
	PreviewID          uuid.UUID
	TargetRevisionID   uuid.UUID
	ExpectedRevisionID *uuid.UUID
	Generation         int64
	Files              map[string][]byte
	Modes              map[string]string
}

// ResetRequest encapsulates parameters to wipe disposable preview state and reinitialize bindings/migrations.
type ResetRequest struct {
	PreviewID        uuid.UUID
	TargetRevisionID uuid.UUID
	Generation       int64
	Files            map[string][]byte
	Modes            map[string]string
}

// RestartRequest encapsulates parameters to recycle active preview compute.
type RestartRequest struct {
	TargetRevisionID uuid.UUID
	Files            map[string][]byte
	Modes            map[string]string
	PreviewID        uuid.UUID
	Generation       int64
}

// StopRequest encapsulates parameters to stop and release active preview compute.
type StopRequest struct {
	PreviewID  uuid.UUID
	Generation int64
}

// RuntimeState reflects the observed state of a preview runtime.
type RuntimeState struct {
	Status             string
	CurrentRevisionID  *uuid.UUID
	URL                string
	ErrorCode          *string
	AcceptedGeneration int64
}

// PreviewRuntime defines the narrow provider capability boundary for preview compute.
type PreviewRuntime interface {
	Start(ctx context.Context, req StartRequest) (string, error)
	Inspect(ctx context.Context, previewID uuid.UUID) (RuntimeState, error)
	SyncRevision(ctx context.Context, req SyncRevisionRequest) error
	Reset(ctx context.Context, req ResetRequest) error
	Restart(ctx context.Context, req RestartRequest) error
	Stop(ctx context.Context, req StopRequest) error
}
