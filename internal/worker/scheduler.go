package worker

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/outbox"
)

// ScheduledTask status constants
const (
	ScheduledTaskStatusPending    = "pending"
	ScheduledTaskStatusDispatched = "dispatched"
)

// ScheduledTask represents a delayed or scheduled unit of work.
type ScheduledTask struct {
	bun.BaseModel `bun:"table:scheduled_tasks,alias:st"`

	ID        uuid.UUID       `bun:"id,pk,type:uuid"`
	TaskType  string          `bun:"task_type"`
	Payload   json.RawMessage `bun:"payload,type:jsonb"`
	RunAt     time.Time `bun:"run_at"`
	Status    string    `bun:"status"`
	Attempts  int       `bun:"attempts"`
	CreatedAt time.Time `bun:"created_at"`
}

// Scheduler scans for due tasks and dispatches them via the transactional outbox.
type Scheduler struct {
	db           *bun.DB
	logger       *slog.Logger
	pollInterval time.Duration
	batchSize    int
}

// NewScheduler creates a Scheduler.
func NewScheduler(db *bun.DB, logger *slog.Logger) *Scheduler {
	return &Scheduler{
		db:           db,
		logger:       logger,
		pollInterval: 1 * time.Second,
		batchSize:    20,
	}
}

// Start begins the scheduler scanning loop.
func (s *Scheduler) Start(ctx context.Context) error {
	s.logger.Info("starting scheduler scanner loop")
	ticker := time.NewTicker(s.pollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			s.logger.Info("stopping scheduler scanner loop")
			return ctx.Err()
		case <-ticker.C:
			if err := s.scanDueTasks(ctx); err != nil {
				s.logger.Error("failed to scan due scheduled tasks", "error", err)
			}
		}
	}
}

func (s *Scheduler) scanDueTasks(ctx context.Context) error {
	now := time.Now().UTC()

	return database.RunInTx(ctx, s.db, func(ctx context.Context, tx bun.Tx) error {
		var tasks []ScheduledTask
		err := tx.NewSelect().
			Model(&tasks).
			Where("status = ?", ScheduledTaskStatusPending).
			Where("run_at <= ?", now).
			Order("run_at ASC").
			Limit(s.batchSize).
			For("UPDATE SKIP LOCKED").
			Scan(ctx)
		if err != nil {
			return fmt.Errorf("select due scheduled tasks: %w", err)
		}

		for _, task := range tasks {
			// Enqueue outbox event for the task
			err := outbox.Enqueue(
				ctx,
				tx,
				"scheduled_task",
				task.ID,
				task.TaskType,
				task.Payload,
				map[string]string{"scheduled_task_id": task.ID.String()},
			)
			if err != nil {
				return fmt.Errorf("enqueue outbox event for scheduled task: %w", err)
			}

			// Mark task dispatched using WherePK
			task.Status = ScheduledTaskStatusDispatched
			_, err = tx.NewUpdate().
				Model(&task).
				Column("status").
				WherePK().
				Exec(ctx)
			if err != nil {
				return fmt.Errorf("update scheduled task status: %w", err)
			}
		}

		return nil
	})
}
