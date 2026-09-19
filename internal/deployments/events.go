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

// OperationEventPayload defines the strongly-typed schema for deployment operations delivered via outbox.
type OperationEventPayload struct {
	OperationID  uuid.UUID `json:"operation_id"`
	DeploymentID uuid.UUID `json:"deployment_id"`
	Type         string    `json:"type"`
	RequestID    string    `json:"request_id,omitempty"`
}

// EnqueueOperationEvent enqueues a strongly-typed deployment operation event to the transactional outbox.
func EnqueueOperationEvent(
	ctx context.Context,
	tx bun.Tx,
	payload OperationEventPayload,
) error {
	if payload.OperationID == uuid.Nil {
		return errors.New("operation_id is required")
	}
	if payload.DeploymentID == uuid.Nil {
		return errors.New("deployment_id is required")
	}
	if payload.Type == "" {
		payload.Type = operations.TypeDeploySandbox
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
		"operation_id":  payload.OperationID.String(),
		"deployment_id": payload.DeploymentID.String(),
		"type":          payload.Type,
		"request_id":    reqID,
	}

	return outbox.Enqueue(
		ctx,
		tx,
		operations.TopicOperation,
		payload.OperationID,
		operations.EventTypeCreated,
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
	if p.DeploymentID == uuid.Nil {
		return OperationEventPayload{}, errors.New("missing or invalid deployment_id in payload")
	}

	return p, nil
}
