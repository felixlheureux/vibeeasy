package worker

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/outbox"
	"github.com/vibeeasy/platform/internal/platform/queue"
)

// Publisher scans pending outbox events and dispatches them to the configured queue.
type Publisher struct {
	db           *bun.DB
	q            queue.Queue
	logger       *slog.Logger
	pollInterval time.Duration
	batchSize    int
}

// NewPublisher creates an outbox Publisher.
func NewPublisher(db *bun.DB, q queue.Queue, logger *slog.Logger) *Publisher {
	return &Publisher{
		db:           db,
		q:            q,
		logger:       logger,
		pollInterval: 250 * time.Millisecond,
		batchSize:    50,
	}
}

// Start runs the outbox publishing loop until context is canceled.
func (p *Publisher) Start(ctx context.Context) error {
	p.logger.Info("starting outbox publisher loop")
	ticker := time.NewTicker(p.pollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			p.logger.Info("stopping outbox publisher loop")
			return ctx.Err()
		case <-ticker.C:
			if _, err := p.publishBatch(ctx); err != nil {
				p.logger.Error("failed to publish outbox batch", "error", err)
			}
		}
	}
}

// Flush drains and publishes all pending outbox events immediately.
func (p *Publisher) Flush(ctx context.Context) (int, error) {
	total := 0
	for {
		count, err := p.publishBatch(ctx)
		if err != nil {
			return total, err
		}
		total += count
		if count == 0 {
			break
		}
	}
	return total, nil
}

func (p *Publisher) publishBatch(ctx context.Context) (int, error) {
	var events []outbox.Event
	err := p.db.NewSelect().
		Model(&events).
		Where("status = ?", outbox.StatusPending).
		Order("created_at ASC").
		Limit(p.batchSize).
		Scan(ctx)
	if err != nil {
		return 0, database.Normalize(fmt.Errorf("select pending outbox events: %w", err))
	}

	if len(events) == 0 {
		return 0, nil
	}

	publishedCount := 0
	for _, event := range events {
		// Queue name maps to event type (or "platform-events")
		queueName := "platform-events"
		if event.EventType != "" {
			queueName = event.EventType
		}

		const maxPublishAttempts = 10
		if err := p.q.Publish(ctx, queueName, event.Payload, 0); err != nil {
			newAttempts := event.Attempts + 1
			p.logger.Error("failed to dispatch outbox event to queue",
				"event_id", event.ID,
				"event_type", event.EventType,
				"attempts", newAttempts,
				"error", err,
			)

			if newAttempts >= maxPublishAttempts {
				p.logger.Error("outbox event exceeded max publish attempts, marking failed",
					"event_id", event.ID,
					"attempts", newAttempts,
				)
				_, _ = p.db.NewUpdate().
					Model((*outbox.Event)(nil)).
					Set("attempts = ?", newAttempts).
					Set("status = ?", outbox.StatusFailed).
					Where("id = ?", event.ID).
					Exec(ctx)
			} else {
				_, _ = p.db.NewUpdate().
					Model((*outbox.Event)(nil)).
					Set("attempts = ?", newAttempts).
					Where("id = ?", event.ID).
					Exec(ctx)
			}
			continue
		}

		now := time.Now().UTC()
		event.Status = outbox.StatusPublished
		event.PublishedAt = &now
		_, err = p.db.NewUpdate().
			Model(&event).
			Column("status", "published_at").
			WherePK().
			Exec(ctx)
		if err != nil {
			p.logger.Error("failed to mark outbox event published",
				"event_id", event.ID,
				"error", err,
			)
		} else {
			publishedCount++
		}
	}

	return publishedCount, nil
}
