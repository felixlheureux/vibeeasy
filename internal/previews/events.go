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

// EnqueueOperationEvent enqueues a pure operation wake-up event to the transactional outbox.
func EnqueueOperationEvent(
	ctx context.Context,
	tx bun.Tx,
	opID uuid.UUID,
) error {
	if opID == uuid.Nil {
		return errors.New("operation_id is required")
	}

	reqID := logging.RequestIDFromContext(ctx)
	headers := map[string]string{}
	if reqID != "" {
		headers["request_id"] = reqID
	}

	bodyMap := map[string]any{
		"operation_id": opID.String(),
	}

	return outbox.Enqueue(
		ctx,
		tx,
		EventTopicOperation,
		opID,
		EventTypeCreated,
		bodyMap,
		headers,
	)
}

// OperationPayload represents the durable workflow arguments stored in operations.input.
type OperationPayload struct {
	PreviewID        uuid.UUID  `json:"preview_id"`
	Generation       int64      `json:"generation"`
	TargetRevisionID *uuid.UUID `json:"target_revision_id,omitempty"`
}

// ParseOperationPayload decodes and validates operation input parameters from operations.input.
func ParseOperationPayload(raw map[string]any) (OperationPayload, error) {
	bytes, err := json.Marshal(raw)
	if err != nil {
		return OperationPayload{}, fmt.Errorf("marshal raw payload: %w", err)
	}

	var p OperationPayload
	if err := json.Unmarshal(bytes, &p); err != nil {
		return OperationPayload{}, fmt.Errorf("unmarshal operation payload: %w", err)
	}

	if p.PreviewID == uuid.Nil {
		return OperationPayload{}, errors.New("missing or invalid preview_id in payload")
	}

	return p, nil
}
