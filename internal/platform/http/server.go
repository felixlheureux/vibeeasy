package http

import (
	"context"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Config holds configuration for the HTTP server.
type Config struct {
	Port           int
	IsDev          bool
	AllowedOrigins []string
}

// Server wraps Echo v5 engine with configured routes and middleware.
type Server struct {
	Echo       *echo.Echo
	cfg        Config
	httpServer *http.Server
}

// NewServer initializes the Echo HTTP server with standard middlewares and error handlers.
func NewServer(cfg Config) *Server {
	e := echo.New()

	// Attach custom validator and centralized error handler
	e.Validator = NewCustomValidator()
	e.HTTPErrorHandler = CentralizedHTTPErrorHandler

	// Global middlewares
	e.Use(RecoverMiddleware())
	e.Use(RequestIDMiddleware())
	e.Use(LoggingMiddleware())

	allowedOrigins := cfg.AllowedOrigins
	if len(allowedOrigins) == 0 {
		allowedOrigins = identity.DefaultAllowedOrigins()
	}
	e.Use(OriginMiddleware(allowedOrigins))

	// Health check probe endpoint (unauthenticated)
	e.GET("/healthz", func(c *echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{
			"status": "healthy",
		})
	})

	return &Server{
		Echo: e,
		cfg:  cfg,
	}
}

// V1Group returns an authenticated Echo route group under /v1.
func (s *Server) V1Group() *echo.Group {
	v1 := s.Echo.Group("/v1")
	v1.Use(AuthMiddleware(s.cfg.IsDev))
	return v1
}

// Start begins listening on the configured address using standard http.Server.
func (s *Server) Start(addr string) error {
	s.httpServer = &http.Server{
		Addr:    addr,
		Handler: s.Echo,
	}
	return s.httpServer.ListenAndServe()
}

// Shutdown gracefully terminates the HTTP server.
func (s *Server) Shutdown(ctx context.Context) error {
	if s.httpServer != nil {
		return s.httpServer.Shutdown(ctx)
	}
	return nil
}
