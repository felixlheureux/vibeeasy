package worker

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/operations"
	"github.com/vibeeasy/platform/internal/platform/logging"
	"github.com/vibeeasy/platform/internal/platform/queue"
)

// WorkflowHandler is the function signature invoked when a worker successfully claims an operation.
type WorkflowHandler func(ctx context.Context, opID uuid.UUID, payload map[string]any, leaseOwner string, leaseGeneration int) error

// Consumer coordinates reading operation queue events, acquiring leases, and dispatching workflows.
type Consumer struct {
	db           *bun.DB
	q            queue.Queue
	leaseManager *LeaseManager
	logger       *slog.Logger
	handlers     map[string]WorkflowHandler
}

// NewConsumer creates an operation Consumer.
func NewConsumer(db *bun.DB, q queue.Queue, leaseManager *LeaseManager, logger *slog.Logger) *Consumer {
	return &Consumer{
		db:           db,
		q:            q,
		leaseManager: leaseManager,
		logger:       logger,
		handlers:     make(map[string]WorkflowHandler),
	}
}

// RegisterHandler registers a workflow handler for a given operation type (e.g. "deploy_sandbox").
func (c *Consumer) RegisterHandler(opType string, handler WorkflowHandler) {
	c.handlers[opType] = handler
}

// Start runs the consumer loop for operation events until ctx is canceled.
func (c *Consumer) Start(ctx context.Context) error {
	c.logger.Info("starting operation queue consumer loop")
	return c.q.Consume(ctx, operations.EventTypeCreated, func(msgCtx context.Context, msg queue.Message) error {
		return c.processMessage(msgCtx, msg)
	})
}

func (c *Consumer) processMessage(ctx context.Context, msg queue.Message) error {
	var payload map[string]any
	if err := json.Unmarshal(msg.Body, &payload); err != nil {
		c.logger.Error("failed to unmarshal operation event payload", "error", err)
		return nil // discard malformed message
	}

	opIDStr, _ := payload["operation_id"].(string)

	opID, err := uuid.Parse(opIDStr)
	if err != nil {
		c.logger.Error("invalid operation_id in queue payload", "operation_id", opIDStr, "error", err)
		return nil
	}

	reqID, _ := payload["request_id"].(string)
	logger := c.logger
	if reqID != "" {
		logger = logger.With("request_id", reqID)
		ctx = logging.WithRequestID(ctx, reqID)
	}

	// 1. Attempt to claim operation lease
	gen, err := c.leaseManager.AcquireLease(ctx, opID)
	if err != nil {
		logger.Debug("could not acquire lease for operation (likely already claimed or terminal)",
			"operation_id", opID,
			"error", err,
		)
		return nil
	}

	leaseReleased := false
	defer func() {
		if !leaseReleased {
			_ = c.leaseManager.ReleaseLease(context.Background(), opID, gen)
		}
	}()

	// 2. Load authoritative operation from PostgreSQL
	op := new(operations.Operation)
	if err := c.db.NewSelect().Model(op).Where("id = ?", opID).Scan(ctx); err != nil {
		logger.Error("failed to load operation for claimed lease",
			"operation_id", opID,
			"error", err,
		)
		return nil
	}

	handler, exists := c.handlers[op.Type]
	if !exists {
		logger.Error("no workflow handler registered for operation type",
			"type", op.Type,
			"operation_id", opID,
		)
		return nil
	}

	logger.Info("claimed operation lease, dispatching workflow",
		"operation_id", opID,
		"type", op.Type,
		"lease_generation", gen,
		"lease_owner", c.leaseManager.workerID,
	)

	// 3. Execute workflow under active lease with managed background heartbeat
	wfCtx, cancelWf := context.WithCancel(ctx)
	defer cancelWf()

	heartbeatDone := make(chan struct{})
	go func() {
		ticker := time.NewTicker(10 * time.Second)
		defer ticker.Stop()

		for {
			select {
			case <-heartbeatDone:
				return
			case <-wfCtx.Done():
				return
			case <-ticker.C:
				if err := c.leaseManager.ExtendLease(ctx, opID, gen); err != nil {
					c.logger.Error("failed to extend operation lease, halting workflow execution",
						"operation_id", opID,
						"lease_generation", gen,
						"error", err,
					)
					cancelWf()
					return
				}
			}
		}
	}()

	opPayload := op.Input
	if opPayload == nil {
		opPayload = make(map[string]any)
	}

	wfErr := handler(wfCtx, opID, opPayload, c.leaseManager.workerID, gen)
	close(heartbeatDone)

	if wfErr != nil {
		c.logger.Error("workflow execution failed",
			"operation_id", opID,
			"error", wfErr,
		)
	} else {
		c.logger.Info("workflow execution completed successfully",
			"operation_id", opID,
		)
	}

	// 4. Release lease
	leaseReleased = true
	_ = c.leaseManager.ReleaseLease(ctx, opID, gen)

	return wfErr
}

// LeaseManager returns the underlying LeaseManager.
func (c *Consumer) LeaseManager() *LeaseManager {
	return c.leaseManager
}
