package http

import (
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/logging"
)

// RequestIDMiddleware extracts or generates a Request-Id header (req_...),
// binds it to the response header, Echo context, and request Go context.
func RequestIDMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			reqID := c.Request().Header.Get("Request-Id")
			if reqID == "" {
				reqID = c.Request().Header.Get("X-Request-Id")
			}
			if reqID == "" {
				reqID = id.NewRequestID()
			}

			c.Response().Header().Set("Request-Id", reqID)
			c.Set("request_id", reqID)

			ctx := logging.WithFields(c.Request().Context(), logging.AttrRequestID(reqID))
			c.SetRequest(c.Request().WithContext(ctx))

			return next(c)
		}
	}
}

// LoggingMiddleware logs each HTTP request's method, path, status, duration, and actor.
func LoggingMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			start := time.Now()
			err := next(c)
			req := c.Request()
			duration := time.Since(start)
			_, status := echo.ResolveResponseStatus(c.Response(), err)
			if err != nil {
				var appErr *apperror.Error
				var echoErr *echo.HTTPError
				if errors.As(err, &appErr) {
					status, _, _ = mapAppError(appErr.Code)
				} else if errors.As(err, &echoErr) {
					status = echoErr.Code
				}
			}

			reqID, _ := c.Get("request_id").(string)
			actorID := ""
			if actor, ok := c.Get("actor").(identity.Actor); ok {
				actorID = actor.ID
			}

			slog.InfoContext(req.Context(), "HTTP request completed",
				slog.String("method", req.Method),
				slog.String("path", req.URL.Path),
				slog.Int("status", status),
				slog.Duration("duration", duration),
				slog.String("request_id", reqID),
				slog.String("actor_id", actorID),
			)

			return err
		}
	}
}

// AuthMiddleware resolves Bearer authentication and injects the Actor into context.
func AuthMiddleware(isDev bool) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			authHeader := c.Request().Header.Get("Authorization")
			actor, err := identity.ResolveBearerToken(authHeader, isDev)
			if err != nil {
				return err
			}

			c.Set("actor", actor)
			ctx := identity.WithActor(c.Request().Context(), actor)
			c.SetRequest(c.Request().WithContext(ctx))

			return next(c)
		}
	}
}

// OriginMiddleware enforces browser Origin validation against allowed origins.
func OriginMiddleware(allowedOrigins []string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			origin := c.Request().Header.Get("Origin")
			if err := identity.ValidateOrigin(origin, allowedOrigins); err != nil {
				return err
			}
			return next(c)
		}
	}
}

// RecoverMiddleware intercepts panics, converts them into internal apperrors,
// and ensures technical panic details are never leaked to clients.
func RecoverMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) (err error) {
			defer func() {
				if r := recover(); r != nil {
					err = apperror.Internal(fmt.Errorf("panic: %v", r))
				}
			}()
			return next(c)
		}
	}
}
