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
}

// NewEngine constructs a worker Engine.
func NewEngine(db *bun.DB, q queue.Queue, logger *slog.Logger) *Engine {
	return &Engine{
		db:        db,
		q:         q,
		logger:    logger,
		publisher: NewPublisher(db, q, logger),
		scheduler: NewScheduler(db, logger),
	}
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

	// Wait for context cancellation
	<-ctx.Done()
	e.logger.Info("shutting down worker engine, waiting for loops to finish...")
	wg.Wait()
	e.logger.Info("worker engine shutdown complete")

	return nil
}
