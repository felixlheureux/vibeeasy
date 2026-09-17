package worker

import (
	"context"
	"log/slog"
	"sync"

	"github.com/uptrace/bun"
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
func (e *Engine) Start(ctx context.Context) error {
	e.logger.Info("starting VibeEasy background worker engine")

	var wg sync.WaitGroup

	// 1. Outbox publisher loop
	wg.Add(1)
	go func() {
		defer wg.Done()
		_ = e.publisher.Start(ctx)
	}()

	// 2. Scheduler scanner loop
	wg.Add(1)
	go func() {
		defer wg.Done()
		_ = e.scheduler.Start(ctx)
	}()

	// 3. Operation consumer loop
	wg.Add(1)
	go func() {
		defer wg.Done()
		_ = e.consumer.Start(ctx)
	}()

	// Wait for context cancellation
	<-ctx.Done()
	e.logger.Info("shutting down worker engine, waiting for loops to finish...")
	wg.Wait()
	e.logger.Info("worker engine shutdown complete")

	return nil
}
