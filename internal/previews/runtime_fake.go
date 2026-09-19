package previews

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// ErrStaleGeneration indicates a command generation is strictly older than what the runtime has already accepted.
var ErrStaleGeneration = errors.New("runtime command generation is superseded")

// ErrGenerationConflict indicates equal generation was submitted with differing command parameters.
var ErrGenerationConflict = errors.New("runtime command generation conflict: differing command at same generation")

type fakeControlFence struct {
	acceptedGeneration int64
	acceptedCommand    string
	acceptedRevisionID *uuid.UUID
}

type fakePreviewSession struct {
	previewID          uuid.UUID
	appID              uuid.UUID
	currentRevisionID  *uuid.UUID
	status             string
	url                string
	lastErrorCode      *string
	acceptedGeneration int64
	acceptedCommand    string
	acceptedRevisionID *uuid.UUID
	files              map[string][]byte
	resetCount         int
	restartCount       int
	stopCount          int
}

// FakeRuntime provides a thread-safe in-memory implementation of PreviewRuntime for tests and dev.
type FakeRuntime struct {
	mu              sync.RWMutex
	sessions        map[uuid.UUID]*fakePreviewSession
	fences          map[uuid.UUID]*fakeControlFence
	simulatedErrors map[uuid.UUID]string
	globalError     string
}

// NewFakeRuntime creates a new FakeRuntime instance.
func NewFakeRuntime() *FakeRuntime {
	return &FakeRuntime{
		sessions:        make(map[uuid.UUID]*fakePreviewSession),
		fences:          make(map[uuid.UUID]*fakeControlFence),
		simulatedErrors: make(map[uuid.UUID]string),
	}
}

// SetSimulatedError sets an intentional failure for a specific preview ID.
func (f *FakeRuntime) SetSimulatedError(previewID uuid.UUID, errMsg string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.simulatedErrors[previewID] = errMsg
}

// ClearSimulatedError clears the simulated failure for a preview ID.
func (f *FakeRuntime) ClearSimulatedError(previewID uuid.UUID) {
	f.mu.Lock()
	defer f.mu.Unlock()
	delete(f.simulatedErrors, previewID)
}

// SetGlobalError configures a failure on all upcoming operations.
func (f *FakeRuntime) SetGlobalError(errMsg string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.globalError = errMsg
}

func (f *FakeRuntime) checkAndAdvanceFence(
	previewID uuid.UUID,
	generation int64,
	command string,
	revisionID *uuid.UUID,
) error {
	fence, exists := f.fences[previewID]
	if !exists {
		fence = &fakeControlFence{}
		f.fences[previewID] = fence
	}

	if generation < fence.acceptedGeneration {
		return ErrStaleGeneration
	}
	if generation == fence.acceptedGeneration {
		if fence.acceptedCommand == command {
			if revisionID == nil && fence.acceptedRevisionID == nil {
				return nil // idempotent retry
			}
			if revisionID != nil && fence.acceptedRevisionID != nil && *revisionID == *fence.acceptedRevisionID {
				return nil // idempotent retry
			}
		}
		return ErrGenerationConflict
	}

	fence.acceptedGeneration = generation
	fence.acceptedCommand = command
	if revisionID != nil {
		revCopy := *revisionID
		fence.acceptedRevisionID = &revCopy
	} else {
		fence.acceptedRevisionID = nil
	}
	return nil
}

// Start creates or resumes the runtime session.
func (f *FakeRuntime) Start(ctx context.Context, req StartRequest) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.globalError != "" {
		return "", errors.New(f.globalError)
	}
	if errStr, exists := f.simulatedErrors[req.PreviewID]; exists {
		return "", errors.New(errStr)
	}

	if err := f.checkAndAdvanceFence(req.PreviewID, req.Generation, "start", &req.TargetRevisionID); err != nil {
		if errors.Is(err, ErrStaleGeneration) {
			if session, ok := f.sessions[req.PreviewID]; ok {
				return session.url, err
			}
		}
		return "", err
	}

	session, exists := f.sessions[req.PreviewID]
	if !exists {
		session = &fakePreviewSession{
			previewID: req.PreviewID,
			appID:     req.AppID,
		}
		f.sessions[req.PreviewID] = session
	}

	session.acceptedGeneration = req.Generation
	session.acceptedCommand = "start"
	revCopy := req.TargetRevisionID
	session.acceptedRevisionID = &revCopy
	session.currentRevisionID = &revCopy
	session.status = StatusReady
	session.url = fmt.Sprintf("https://%s.preview.vibeeasy.dev", strings.ReplaceAll(id.Format(id.PrefixPreview, req.PreviewID), "_", "-"))
	session.files = req.Files
	session.lastErrorCode = nil

	return session.url, nil
}

// Inspect returns the current observed runtime state.
func (f *FakeRuntime) Inspect(ctx context.Context, previewID uuid.UUID) (RuntimeState, error) {
	f.mu.RLock()
	defer f.mu.RUnlock()

	var acceptedGen int64
	if fence, ok := f.fences[previewID]; ok {
		acceptedGen = fence.acceptedGeneration
	}

	session, exists := f.sessions[previewID]
	if !exists {
		return RuntimeState{
			Status:             StatusStopped,
			AcceptedGeneration: acceptedGen,
		}, nil
	}

	return RuntimeState{
		Status:             session.status,
		CurrentRevisionID:  session.currentRevisionID,
		URL:                session.url,
		ErrorCode:          session.lastErrorCode,
		AcceptedGeneration: acceptedGen,
	}, nil
}

// SyncRevision applies new files and targets a new revision.
func (f *FakeRuntime) SyncRevision(ctx context.Context, req SyncRevisionRequest) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.globalError != "" {
		return errors.New(f.globalError)
	}
	if errStr, exists := f.simulatedErrors[req.PreviewID]; exists {
		return errors.New(errStr)
	}

	if err := f.checkAndAdvanceFence(req.PreviewID, req.Generation, "sync", &req.TargetRevisionID); err != nil {
		return err
	}

	session, exists := f.sessions[req.PreviewID]
	if !exists {
		return fmt.Errorf("preview %s runtime session not found", req.PreviewID)
	}

	session.acceptedGeneration = req.Generation
	session.acceptedCommand = "sync"
	revCopy := req.TargetRevisionID
	session.acceptedRevisionID = &revCopy
	session.currentRevisionID = &revCopy
	session.status = StatusReady
	session.files = req.Files
	session.lastErrorCode = nil

	return nil
}

// Reset clears simulated state and restores bindings.
func (f *FakeRuntime) Reset(ctx context.Context, req ResetRequest) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.globalError != "" {
		return errors.New(f.globalError)
	}
	if errStr, exists := f.simulatedErrors[req.PreviewID]; exists {
		return errors.New(errStr)
	}

	if err := f.checkAndAdvanceFence(req.PreviewID, req.Generation, "reset", &req.TargetRevisionID); err != nil {
		return err
	}

	session, exists := f.sessions[req.PreviewID]
	if !exists {
		return fmt.Errorf("preview %s runtime session not found", req.PreviewID)
	}

	session.acceptedGeneration = req.Generation
	session.acceptedCommand = "reset"
	revCopy := req.TargetRevisionID
	session.acceptedRevisionID = &revCopy
	session.currentRevisionID = &revCopy
	session.status = StatusReady
	session.files = req.Files
	session.resetCount++
	session.lastErrorCode = nil

	return nil
}

// Restart recycles active compute.
func (f *FakeRuntime) Restart(ctx context.Context, req RestartRequest) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.globalError != "" {
		return errors.New(f.globalError)
	}
	if errStr, exists := f.simulatedErrors[req.PreviewID]; exists {
		return errors.New(errStr)
	}

	if err := f.checkAndAdvanceFence(req.PreviewID, req.Generation, "restart", nil); err != nil {
		return err
	}

	session, exists := f.sessions[req.PreviewID]
	if !exists {
		return fmt.Errorf("preview %s runtime session not found", req.PreviewID)
	}

	session.acceptedGeneration = req.Generation
	session.acceptedCommand = "restart"
	session.status = StatusReady
	session.restartCount++
	session.lastErrorCode = nil

	return nil
}

// Stop halts the preview compute.
func (f *FakeRuntime) Stop(ctx context.Context, req StopRequest) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	if f.globalError != "" {
		return errors.New(f.globalError)
	}
	if errStr, exists := f.simulatedErrors[req.PreviewID]; exists {
		return errors.New(errStr)
	}

	if err := f.checkAndAdvanceFence(req.PreviewID, req.Generation, "stop", nil); err != nil {
		return err
	}

	session, exists := f.sessions[req.PreviewID]
	if !exists {
		return nil
	}

	session.acceptedGeneration = req.Generation
	session.acceptedCommand = "stop"
	session.status = StatusStopped
	session.stopCount++
	session.lastErrorCode = nil

	return nil
}

// GetSessionFiles returns the files stored in fake runtime for testing assertions.
func (f *FakeRuntime) GetSessionFiles(previewID uuid.UUID) map[string][]byte {
	f.mu.RLock()
	defer f.mu.RUnlock()
	if s, ok := f.sessions[previewID]; ok {
		return s.files
	}
	return nil
}
