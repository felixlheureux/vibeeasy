package deployments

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
		operations.TopicOperation,
		opID,
		operations.EventTypeCreated,
		bodyMap,
		headers,
	)
}

// OperationPayload represents the durable workflow arguments stored in operations.input.
type OperationPayload struct {
	DeploymentID uuid.UUID `json:"deployment_id"`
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

	if p.DeploymentID == uuid.Nil {
		return OperationPayload{}, errors.New("missing or invalid deployment_id in payload")
	}

	return p, nil
}
