package previews

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/logging"
	"github.com/vibeeasy/platform/internal/platform/outbox"
)

// Operation event types.
const (
	OperationTypeStart   = "start_preview"
	OperationTypeSync    = "sync_preview"
	OperationTypeReset   = "reset_preview"
	OperationTypeRestart = "restart_preview"
	OperationTypeStop    = "stop_preview"

	EventTopicOperation = operations.TopicOperation
	EventTypeCreated    = operations.EventTypeCreated
)

// OperationEventPayload defines the strongly-typed schema for preview operations delivered via outbox.
type OperationEventPayload struct {
	OperationID      uuid.UUID  `json:"operation_id"`
	PreviewID        uuid.UUID  `json:"preview_id"`
	Generation       int64      `json:"generation"`
	Type             string     `json:"type"`
	TargetRevisionID *uuid.UUID `json:"target_revision_id,omitempty"`
	RequestID        string     `json:"request_id,omitempty"`
}

// EnqueueOperationEvent enqueues a strongly-typed preview operation event to the transactional outbox.
func EnqueueOperationEvent(
	ctx context.Context,
	tx bun.Tx,
	payload OperationEventPayload,
) error {
	if payload.OperationID == uuid.Nil {
		return errors.New("operation_id is required")
	}
	if payload.PreviewID == uuid.Nil {
		return errors.New("preview_id is required")
	}
	if payload.Type == "" {
		return errors.New("operation type is required")
	}

	reqID := payload.RequestID
	if reqID == "" {
		reqID = logging.RequestIDFromContext(ctx)
		payload.RequestID = reqID
	}

	headers := map[string]string{}
	if reqID != "" {
		headers["request_id"] = reqID
	}

	bodyMap := map[string]any{
		"operation_id": payload.OperationID.String(),
		"preview_id":   payload.PreviewID.String(),
		"generation":   payload.Generation,
		"type":         payload.Type,
		"request_id":   reqID,
	}
	if payload.TargetRevisionID != nil {
		bodyMap["target_revision_id"] = payload.TargetRevisionID.String()
	}

	return outbox.Enqueue(
		ctx,
		tx,
		EventTopicOperation,
		payload.OperationID,
		EventTypeCreated,
		bodyMap,
		headers,
	)
}

// ParseOperationPayload decodes and validates a raw queue payload into a strongly-typed OperationEventPayload.
func ParseOperationPayload(raw map[string]any) (OperationEventPayload, error) {
	bytes, err := json.Marshal(raw)
	if err != nil {
		return OperationEventPayload{}, fmt.Errorf("marshal raw payload: %w", err)
	}

	var p OperationEventPayload
	if err := json.Unmarshal(bytes, &p); err != nil {
		return OperationEventPayload{}, fmt.Errorf("unmarshal operation payload: %w", err)
	}

	if p.OperationID == uuid.Nil {
		return OperationEventPayload{}, errors.New("missing or invalid operation_id in payload")
	}
	if p.PreviewID == uuid.Nil {
		return OperationEventPayload{}, errors.New("missing or invalid preview_id in payload")
	}
	if p.Type == "" {
		return OperationEventPayload{}, errors.New("missing operation type in payload")
	}

	return p, nil
}
