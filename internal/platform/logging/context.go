package logging

import (
	"context"
	"log/slog"
)

type loggerContextKey struct{}
type requestIDContextKey struct{}

// WithRequestID stores the request ID in context and enriches the logger with AttrRequestID.
func WithRequestID(ctx context.Context, reqID string) context.Context {
	if ctx == nil {
		ctx = context.Background()
	}
	ctx = context.WithValue(ctx, requestIDContextKey{}, reqID)
	return WithFields(ctx, AttrRequestID(reqID))
}

// RequestIDFromContext extracts the request ID from context if present.
func RequestIDFromContext(ctx context.Context) string {
	if ctx != nil {
		if id, ok := ctx.Value(requestIDContextKey{}).(string); ok {
			return id
		}
	}
	return ""
}

// WithLogger returns a new Context with the provided logger attached.
func WithLogger(ctx context.Context, logger *slog.Logger) context.Context {
	if ctx == nil {
		ctx = context.Background()
	}
	return context.WithValue(ctx, loggerContextKey{}, logger)
}

// FromContext extracts the logger from context, falling back to slog.Default() if absent.
func FromContext(ctx context.Context) *slog.Logger {
	if ctx != nil {
		if l, ok := ctx.Value(loggerContextKey{}).(*slog.Logger); ok && l != nil {
			return l
		}
	}
	return slog.Default()
}

// WithFields appends structured attributes to the logger in context and returns the updated context.
func WithFields(ctx context.Context, attrs ...slog.Attr) context.Context {
	l := FromContext(ctx)
	args := make([]any, len(attrs))
	for i, a := range attrs {
		args[i] = a
	}
	newL := l.With(args...)
	return WithLogger(ctx, newL)
}

// Canonical log attribute helpers defined in AGENTS.md and Task 01
func AttrRequestID(id string) slog.Attr {
	return slog.String("request_id", id)
}

func AttrWorkspaceID(id string) slog.Attr {
	return slog.String("workspace_id", id)
}

func AttrAppID(id string) slog.Attr {
	return slog.String("app_id", id)
}

func AttrEnvironmentID(id string) slog.Attr {
	return slog.String("environment_id", id)
}

func AttrOperationID(id string) slog.Attr {
	return slog.String("operation_id", id)
}

func AttrErrorCode(code string) slog.Attr {
	return slog.String("error_code", code)
}

func AttrDurationMS(ms int64) slog.Attr {
	return slog.Int64("duration_ms", ms)
}
