package cloudflare

import (
	"net/http"
	"strconv"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/apps"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// LogsHandler exposes HTTP REST endpoints for runtime logs.
type LogsHandler struct {
	cfClient Client
	appsSvc  *apps.Service
}

// NewLogsHandler constructs a LogsHandler.
func NewLogsHandler(cfClient Client, appsSvc *apps.Service) *LogsHandler {
	return &LogsHandler{
		cfClient: cfClient,
		appsSvc:  appsSvc,
	}
}

// RegisterRoutes binds log search routes to the authenticated Echo group.
func (h *LogsHandler) RegisterRoutes(g *echo.Group) {
	g.GET("/logs", h.SearchLogs)
}

// SearchLogs handles GET /v1/logs.
func (h *LogsHandler) SearchLogs(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appIDStr := c.QueryParam("app_id")
	if appIDStr == "" {
		return apperror.New(apperror.CodeValidationFailed, "app_id query param is required")
	}

	appUUID, err := id.Parse(id.PrefixApp, appIDStr)
	if err != nil {
		return err
	}

	// Verify actor has access to this app
	_, err = h.appsSvc.Get(c.Request().Context(), actor, appUUID)
	if err != nil {
		return err
	}

	limit := 50
	if limitStr := c.QueryParam("limit"); limitStr != "" {
		if parsed, err := strconv.Atoi(limitStr); err == nil && parsed > 0 {
			limit = parsed
		}
	}

	filter := LogFilter{
		AppID:       id.Format(id.PrefixApp, appUUID),
		Environment: c.QueryParam("environment"),
		Query:       c.QueryParam("query"),
		Level:       c.QueryParam("level"),
		Limit:       limit,
	}

	logs, err := h.cfClient.SearchLogs(c.Request().Context(), filter)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, platformHTTP.NewListEnvelope(logs, false, "/v1/logs"))
}
