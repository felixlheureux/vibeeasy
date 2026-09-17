package queue

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
)

func TestDevQueue_ConcurrentConsumers(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Skip("skipping integration test; config load failed:", err)
	}

	db, err := database.Connect(cfg.Database)
	if err != nil {
		t.Skip("skipping integration test; database connection failed:", err)
	}
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	queueName := "test-queue-" + uuid.New().String()[:8]
	const messageCount = 20

	// 1. Publish 20 messages
	publisher := NewDevQueue(db, "publisher")
	for i := 0; i < messageCount; i++ {
		payload := []byte(fmt.Sprintf("msg-%d", i))
		if err := publisher.Publish(ctx, queueName, payload, 0); err != nil {
			t.Fatalf("failed to publish message %d: %v", i, err)
		}
	}

	// 2. Run 3 concurrent consumer workers
	var processedCount int64
	seenMap := sync.Map{}

	var wg sync.WaitGroup
	consumerCount := 3

	for i := 0; i < consumerCount; i++ {
		workerID := fmt.Sprintf("worker-%d", i)
		q := NewDevQueue(db, workerID)
		wg.Add(1)

		go func() {
			defer wg.Done()
			_ = q.Consume(ctx, queueName, func(msgCtx context.Context, msg Message) error {
				body := string(msg.Body)
				if _, exists := seenMap.LoadOrStore(body, true); exists {
					t.Errorf("duplicate message received: %s", body)
				}
				atomic.AddInt64(&processedCount, 1)

				if err := msg.Ack(msgCtx); err != nil {
					t.Errorf("failed to ack message: %v", err)
				}

				if atomic.LoadInt64(&processedCount) == messageCount {
					cancel() // all messages processed
				}
				return nil
			})
		}()
	}

	wg.Wait()

	if processed := atomic.LoadInt64(&processedCount); processed != messageCount {
		t.Errorf("expected %d processed messages, got %d", messageCount, processed)
	}
}
