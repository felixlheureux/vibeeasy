package worker

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/outbox"
	"github.com/vibeeasy/platform/internal/platform/queue"
)

// Engine coordinates the background worker runtime loops.
type Engine struct {
	db        *bun.DB
	q         queue.Queue
	logger    *slog.Logger
	publisher *Publisher
	scheduler *Scheduler
	consumer  *Consumer
}

// NewEngine constructs a worker Engine.
func NewEngine(db *bun.DB, q queue.Queue, logger *slog.Logger) *Engine {
	lm := NewLeaseManager(db, "worker-engine", 0)
	return &Engine{
		db:        db,
		q:         q,
		logger:    logger,
		publisher: NewPublisher(db, q, logger),
		scheduler: NewScheduler(db, logger),
		consumer:  NewConsumer(db, q, lm, logger),
	}
}

// RegisterHandler registers a workflow handler with the engine consumer.
func (e *Engine) RegisterHandler(opType string, handler WorkflowHandler) {
	e.consumer.RegisterHandler(opType, handler)
}

// Publisher returns the outbox publisher.
func (e *Engine) Publisher() *Publisher {
	return e.publisher
}

// Consumer returns the queue consumer.
func (e *Engine) Consumer() *Consumer {
	return e.consumer
}

// Start launches the background loops in separate goroutines and waits on context cancellation.
// If any loop exits unexpectedly with an error, the supervisor cancels the context and returns the error.
func (e *Engine) Start(ctx context.Context) error {
	e.logger.Info("starting VibeEasy background worker engine")

	supCtx, supCancel := context.WithCancel(ctx)
	defer supCancel()

	errCh := make(chan error, 4)
	var wg sync.WaitGroup

	// 1. Outbox publisher loop
	wg.Add(1)
	go func() {
		defer wg.Done()
		if err := e.publisher.Start(supCtx); err != nil && !errors.Is(err, context.Canceled) {
			e.logger.Error("outbox publisher loop exited with error", "error", err)
			errCh <- fmt.Errorf("outbox publisher: %w", err)
			supCancel()
		}
	}()

	// 2. Scheduler scanner loop
	wg.Add(1)
	go func() {
		defer wg.Done()
		if err := e.scheduler.Start(supCtx); err != nil && !errors.Is(err, context.Canceled) {
			e.logger.Error("scheduler loop exited with error", "error", err)
			errCh <- fmt.Errorf("scheduler: %w", err)
			supCancel()
		}
	}()

	// 3. Operation consumer loop
	wg.Add(1)
	go func() {
		defer wg.Done()
		if err := e.consumer.Start(supCtx); err != nil && !errors.Is(err, context.Canceled) {
			e.logger.Error("operation consumer loop exited with error", "error", err)
			errCh <- fmt.Errorf("operation consumer: %w", err)
			supCancel()
		}
	}()

	// 4. Recovery scanner loop (discovers expired running operations)
	wg.Add(1)
	go func() {
		defer wg.Done()
		if err := e.startRecoveryLoop(supCtx); err != nil && !errors.Is(err, context.Canceled) {
			e.logger.Error("recovery scanner loop exited with error", "error", err)
			errCh <- fmt.Errorf("recovery scanner: %w", err)
			supCancel()
		}
	}()

	// Wait for context cancellation or unexpected loop failure
	var fatalErr error
	select {
	case <-ctx.Done():
		e.logger.Info("shutting down worker engine, waiting for loops to finish...")
	case fatalErr = <-errCh:
		e.logger.Error("supervisor detected loop failure, initiating worker engine shutdown", "error", fatalErr)
	}

	supCancel()
	wg.Wait()
	e.logger.Info("worker engine shutdown complete")

	return fatalErr
}

// RecoverExpiredBatch scans for running operations whose leases have expired,
// re-enqueues their wake-up events to the outbox, and returns the number of operations recovered.
func (e *Engine) RecoverExpiredBatch(ctx context.Context) (int, error) {
	now := time.Now().UTC()
	var expiredOps []operations.Operation
	err := e.db.NewSelect().
		Model(&expiredOps).
		Where("status = ?", operations.StatusRunning).
		Where("lease_expires_at IS NOT NULL AND lease_expires_at <= ?", now).
		Limit(20).
		Scan(ctx)
	if err != nil {
		return 0, fmt.Errorf("scan expired operations: %w", err)
	}

	count := 0
	for _, op := range expiredOps {
		e.logger.Warn("discovered orphaned operation with expired lease, re-enqueueing event",
			"operation_id", op.ID,
			"lease_generation", op.LeaseGeneration,
			"lease_owner", op.LeaseOwner,
		)
		err := database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
			return outbox.Enqueue(ctx, tx, operations.TopicOperation, op.ID, operations.EventTypeCreated, map[string]any{
				"operation_id": op.ID.String(),
			}, nil)
		})
		if err == nil {
			count++
		}
	}
	return count, nil
}

func (e *Engine) startRecoveryLoop(ctx context.Context) error {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
			if _, err := e.RecoverExpiredBatch(ctx); err != nil {
				e.logger.Error("failed to recover expired operations batch", "error", err)
			}
		}
	}
}
