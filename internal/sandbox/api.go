package sandbox

import (
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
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
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	info, err := h.service.Ensure(c.Request().Context(), actor, c.Param("app_id"))
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, info)
}

type execRequestBody struct {
	Argv    []string          `json:"argv"`
	Command []string          `json:"command,omitempty"`
	Env     map[string]string `json:"env,omitempty"`
	Cwd     string            `json:"cwd,omitempty"`
}

func (h *Handler) handleExec(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	var req execRequestBody
	if err := c.Bind(&req); err != nil {
		return err
	}

	argv := req.Argv
	if len(argv) == 0 {
		argv = req.Command
	}

	res, err := h.service.Exec(c.Request().Context(), actor, c.Param("app_id"), ExecRequest{
		Argv: argv,
		Env:  req.Env,
		Cwd:  req.Cwd,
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
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	var req checkpointRequestBody
	_ = c.Bind(&req)

	res, err := h.service.Checkpoint(c.Request().Context(), actor, c.Param("app_id"), req.Message)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, res)
}

func (h *Handler) handlePreview(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appUUID, err := ParseAppUUID(c.Param("app_id"))
	if err != nil {
		return err
	}

	url, err := h.service.PreviewURL(c.Request().Context(), actor, appUUID.String())
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, map[string]string{
		"url":    url,
		"app_id": id.Format(id.PrefixApp, appUUID),
	})
}

func (h *Handler) handleLogs(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	logs, err := h.service.Logs(c.Request().Context(), actor, c.Param("app_id"))
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, map[string]any{
		"logs": logs,
	})
}
