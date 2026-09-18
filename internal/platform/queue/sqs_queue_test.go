package queue

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"github.com/vibeeasy/platform/internal/platform/config"
)

func TestSQSQueue_FailsExplicitly(t *testing.T) {
	t.Run("fails when disabled", func(t *testing.T) {
		q := NewSQSQueue(config.AWSConfig{Enabled: false})
		err := q.Publish(context.Background(), "test-q", []byte("data"), 0)
		require.Error(t, err)
		require.Contains(t, err.Error(), "not enabled")

		err = q.Consume(context.Background(), "test-q", func(ctx context.Context, msg Message) error { return nil })
		require.Error(t, err)
		require.Contains(t, err.Error(), "not enabled")
	})

	t.Run("fails explicitly when enabled because uncompleted driver", func(t *testing.T) {
		q := NewSQSQueue(config.AWSConfig{Enabled: true})
		err := q.Publish(context.Background(), "test-q", []byte("data"), time.Second)
		require.Error(t, err)
		require.Contains(t, err.Error(), "not yet implemented")

		err = q.Consume(context.Background(), "test-q", func(ctx context.Context, msg Message) error { return nil })
		require.Error(t, err)
		require.Contains(t, err.Error(), "not yet implemented")
	})
}
