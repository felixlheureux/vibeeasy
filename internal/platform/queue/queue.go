package queue

import (
	"context"
	"time"
)

// Message encapsulates a delivered queue message.
type Message struct {
	ID       string
	Body     []byte
	Attempts int
	Ack      func(ctx context.Context) error
}

// Queue defines the transport contract for asynchronous message delivery.
type Queue interface {
	Publish(ctx context.Context, queueName string, body []byte, delay time.Duration) error
	Consume(ctx context.Context, queueName string, handler func(ctx context.Context, msg Message) error) error
}
