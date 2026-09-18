package queue

import (
	"context"
	"fmt"
	"time"

	"github.com/vibeeasy/platform/internal/platform/config"
)

// SQSQueue implements Queue backed by AWS SQS for production deployments.
type SQSQueue struct {
	cfg config.AWSConfig
}

// NewSQSQueue creates an SQS queue adapter.
func NewSQSQueue(cfg config.AWSConfig) *SQSQueue {
	return &SQSQueue{cfg: cfg}
}

// Publish sends a message to AWS SQS.
func (s *SQSQueue) Publish(ctx context.Context, queueName string, body []byte, delay time.Duration) error {
	if !s.cfg.Enabled {
		return fmt.Errorf("AWS SQS queue is not enabled in configuration")
	}
	return fmt.Errorf("AWS SQS queue adapter is not yet implemented: AWS SDK integration pending production cloud platform checkpoint")
}

// Consume polls messages from AWS SQS.
func (s *SQSQueue) Consume(ctx context.Context, queueName string, handler func(ctx context.Context, msg Message) error) error {
	if !s.cfg.Enabled {
		return fmt.Errorf("AWS SQS queue is not enabled in configuration")
	}
	return fmt.Errorf("AWS SQS queue adapter is not yet implemented: AWS SDK integration pending production cloud platform checkpoint")
}
