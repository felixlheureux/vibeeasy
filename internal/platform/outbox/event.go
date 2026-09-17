package outbox

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
)

const (
	StatusPending   = "pending"
	StatusPublished = "published"
	StatusFailed    = "failed"
)

// Event represents an outbox message to be asynchronously dispatched to queues.
type Event struct {
	bun.BaseModel `bun:"table:outbox_events,alias:oe"`

	ID            uuid.UUID         `bun:"id,pk,type:uuid"`
	AggregateType string            `bun:"aggregate_type"`
	AggregateID   uuid.UUID         `bun:"aggregate_id,type:uuid"`
	EventType     string            `bun:"event_type"`
	Payload       json.RawMessage   `bun:"payload,type:jsonb"`
	Headers       map[string]string `bun:"headers,type:jsonb"`
	Status        string            `bun:"status"`
	Attempts      int               `bun:"attempts"`
	PublishedAt   *time.Time        `bun:"published_at"`
	CreatedAt     time.Time         `bun:"created_at"`
}
