package outbox

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
)

// Enqueue persists an event record to the outbox table within the caller's transaction.
func Enqueue(
	ctx context.Context,
	tx bun.Tx,
	aggregateType string,
	aggregateID uuid.UUID,
	eventType string,
	payload any,
	headers map[string]string,
) error {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal outbox payload: %w", err)
	}

	eventID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate outbox event id: %w", err)
	}

	event := &Event{
		ID:            eventID,
		AggregateType: aggregateType,
		AggregateID:   aggregateID,
		EventType:     eventType,
		Payload:       payloadBytes,
		Headers:       headers,
		Status:        StatusPending,
		Attempts:      0,
		CreatedAt:     time.Now().UTC(),
	}

	_, err = tx.NewInsert().
		Model(event).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("enqueue outbox event: %w", err))
	}

	return nil
}
