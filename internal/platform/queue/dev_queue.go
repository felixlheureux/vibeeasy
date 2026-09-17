package queue

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
)

// DevQueueMessage represents the database model for dev_queue_messages.
type DevQueueMessage struct {
	bun.BaseModel `bun:"table:dev_queue_messages,alias:dqm"`

	ID             uuid.UUID       `bun:"id,pk,type:uuid"`
	QueueName      string          `bun:"queue_name"`
	Payload        json.RawMessage `bun:"payload,type:jsonb"`
	AvailableAt    time.Time  `bun:"available_at"`
	ClaimedBy      *string    `bun:"claimed_by"`
	ClaimExpiresAt *time.Time `bun:"claim_expires_at"`
	Attempts       int        `bun:"attempts"`
	CreatedAt      time.Time  `bun:"created_at"`
	AcknowledgedAt *time.Time `bun:"acknowledged_at"`
}

// DevQueue implements Queue using PostgreSQL dev_queue_messages with SKIP LOCKED.
type DevQueue struct {
	db               *bun.DB
	workerID         string
	visibilityTimeout time.Duration
	pollInterval     time.Duration
}

// NewDevQueue creates a PostgreSQL-backed development queue.
func NewDevQueue(db *bun.DB, workerID string) *DevQueue {
	if workerID == "" {
		workerID = "worker-" + uuid.New().String()[:8]
	}
	return &DevQueue{
		db:                db,
		workerID:          workerID,
		visibilityTimeout: 30 * time.Second,
		pollInterval:      100 * time.Millisecond,
	}
}

// Publish enqueues a message with optional delay.
func (q *DevQueue) Publish(ctx context.Context, queueName string, body []byte, delay time.Duration) error {
	now := time.Now().UTC()
	msgID, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate dev queue message id: %w", err)
	}

	var raw json.RawMessage
	if json.Valid(body) {
		raw = json.RawMessage(body)
	} else {
		data, err := json.Marshal(string(body))
		if err != nil {
			return fmt.Errorf("marshal dev queue payload: %w", err)
		}
		raw = json.RawMessage(data)
	}

	msg := &DevQueueMessage{
		ID:          msgID,
		QueueName:   queueName,
		Payload:     raw,
		AvailableAt: now.Add(delay),
		Attempts:    0,
		CreatedAt:   now,
	}

	_, err = q.db.NewInsert().
		Model(msg).
		Exec(ctx)
	if err != nil {
		return database.Normalize(fmt.Errorf("publish to dev queue: %w", err))
	}

	return nil
}

// Consume polls for messages using FOR UPDATE SKIP LOCKED and executes handler.
func (q *DevQueue) Consume(ctx context.Context, queueName string, handler func(ctx context.Context, msg Message) error) error {
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
		}

		claimed, err := q.claimMessage(ctx, queueName)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				time.Sleep(q.pollInterval)
				continue
			}
			return err
		}

		if claimed == nil {
			time.Sleep(q.pollInterval)
			continue
		}

		body := []byte(claimed.Payload)
		var str string
		if len(claimed.Payload) > 0 && claimed.Payload[0] == '"' && json.Unmarshal(claimed.Payload, &str) == nil {
			body = []byte(str)
		}

		msg := Message{
			ID:       claimed.ID.String(),
			Body:     body,
			Attempts: claimed.Attempts,
			Ack: func(ackCtx context.Context) error {
				now := time.Now().UTC()
				msg := &DevQueueMessage{
					ID:             claimed.ID,
					AcknowledgedAt: &now,
				}
				_, err := q.db.NewUpdate().
					Model(msg).
					Column("acknowledged_at").
					WherePK().
					Exec(ackCtx)
				if err != nil {
					return database.Normalize(fmt.Errorf("ack dev queue message: %w", err))
				}
				return nil
			},
		}

		// Process message
		if err := handler(ctx, msg); err != nil {
			// On handler error, message remains unacknowledged and will be reclaimed
			// after claim_expires_at lapses.
			continue
		}
		_ = msg.Ack(ctx)
	}
}

func (q *DevQueue) claimMessage(ctx context.Context, queueName string) (*DevQueueMessage, error) {
	now := time.Now().UTC()
	expiresAt := now.Add(q.visibilityTimeout)

	query := `
		UPDATE dev_queue_messages
		SET claimed_by = ?, claim_expires_at = ?, attempts = attempts + 1
		WHERE id = (
			SELECT id FROM dev_queue_messages
			WHERE queue_name = ?
			  AND available_at <= ?
			  AND (claim_expires_at IS NULL OR claim_expires_at <= ?)
			  AND acknowledged_at IS NULL
			ORDER BY available_at ASC
			FOR UPDATE SKIP LOCKED
			LIMIT 1
		)
		RETURNING id, queue_name, payload, available_at, claimed_by, claim_expires_at, attempts, created_at, acknowledged_at;
	`

	msg := new(DevQueueMessage)
	err := q.db.NewRaw(query, q.workerID, expiresAt, queueName, now, now).
		Scan(ctx, msg)

	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, database.Normalize(fmt.Errorf("claim dev queue message: %w", err))
	}

	return msg, nil
}
