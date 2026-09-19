package sandbox

import (
	"net/http"

	"github.com/google/uuid"
	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// Handler handles HTTP requests for sandbox operations.
type Handler struct {
	service *Service
}

// NewHandler creates a new sandbox Handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes registers sandbox routes onto the provided Echo router group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	sb := g.Group("/apps/:app_id/sandbox")
	sb.POST("/ensure", h.handleEnsure)
	sb.POST("/exec", h.handleExec)
	sb.POST("/checkpoint", h.handleCheckpoint)
	sb.GET("/preview", h.handlePreview)
	sb.GET("/logs", h.handleLogs)
}

func (h *Handler) handleEnsure(c *echo.Context) error {
	rawAppID := c.Param("app_id")
	appID, err := ParseAppID(rawAppID)
	if err != nil {
		return err
	}

	info, err := h.service.Ensure(c.Request().Context(), appID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, info)
}

type execRequestBody struct {
	Command []string          `json:"command"`
	Env     map[string]string `json:"env,omitempty"`
	Cwd     string            `json:"cwd,omitempty"`
}

func (h *Handler) handleExec(c *echo.Context) error {
	rawAppID := c.Param("app_id")
	appID, err := ParseAppID(rawAppID)
	if err != nil {
		return err
	}

	var req execRequestBody
	if err := c.Bind(&req); err != nil {
		return err
	}

	res, err := h.service.Exec(c.Request().Context(), appID, ExecRequest{
		Command: req.Command,
		Env:     req.Env,
		Cwd:     req.Cwd,
	})
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, res)
}

type checkpointRequestBody struct {
	Message string `json:"message"`
}

func (h *Handler) handleCheckpoint(c *echo.Context) error {
	rawAppID := c.Param("app_id")
	appID, err := ParseAppID(rawAppID)
	if err != nil {
		return err
	}

	var req checkpointRequestBody
	_ = c.Bind(&req)

	res, err := h.service.Checkpoint(c.Request().Context(), appID, req.Message)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, res)
}

func (h *Handler) handlePreview(c *echo.Context) error {
	rawAppID := c.Param("app_id")
	appID, err := ParseAppID(rawAppID)
	if err != nil {
		return err
	}

	url, err := h.service.PreviewURL(c.Request().Context(), appID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, map[string]string{
		"url":    url,
		"app_id": id.Format(id.PrefixApp, uMustParse(appID)),
	})
}

func (h *Handler) handleLogs(c *echo.Context) error {
	rawAppID := c.Param("app_id")
	appID, err := ParseAppID(rawAppID)
	if err != nil {
		return err
	}

	logs, err := h.service.Logs(c.Request().Context(), appID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, map[string]any{
		"logs": logs,
	})
}

func uMustParse(raw string) uuid.UUID {
	u, _ := uuid.Parse(raw)
	return u
}
