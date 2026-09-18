package apps

import (
	"context"
	"time"
)

// LogFilter specifies search and scoping criteria for runtime application logs.
type LogFilter struct {
	AppID       string    `json:"app_id"`
	Environment string    `json:"environment,omitempty"`
	StartTime   time.Time `json:"start_time,omitempty"`
	EndTime     time.Time `json:"end_time,omitempty"`
	Query       string    `json:"query,omitempty"`
	Level       string    `json:"level,omitempty"`
	Limit       int       `json:"limit,omitempty"`
}

// LogEntry represents an individual runtime log emitted by a customer Worker.
type LogEntry struct {
	Timestamp time.Time `json:"timestamp"`
	AppID     string    `json:"app_id"`
	EnvName   string    `json:"env_name"`
	Level     string    `json:"level"`
	Message   string    `json:"message"`
	RequestID string    `json:"request_id,omitempty"`
}

// LogSearcher defines the capability required from log aggregation providers.
type LogSearcher interface {
	SearchLogs(ctx context.Context, filter LogFilter) ([]LogEntry, error)
}
