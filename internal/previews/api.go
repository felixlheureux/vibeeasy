package previews

import (
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Handler handles HTTP requests for preview lifecycles.
type Handler struct {
	svc *Service
}

// NewHandler constructs a new preview Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes binds preview routes to the Echo router group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	previews := g.Group("/previews")
	previews.POST("", h.Start)
	previews.GET("/:preview_id", h.Inspect)
	previews.PUT("/:preview_id/target", h.SetRevision)
	previews.POST("/:preview_id/reset", h.Reset)
	previews.POST("/:preview_id/restart", h.Restart)
	previews.POST("/:preview_id/stop", h.Stop)

	g.GET("/apps/:app_id/preview", h.InspectByApp)
}

func extractIdempotencyKey(c *echo.Context, bodyKey string) (string, error) {
	idempKey := strings.TrimSpace(c.Request().Header.Get("Idempotency-Key"))
	if idempKey == "" {
		idempKey = strings.TrimSpace(bodyKey)
	}
	if idempKey == "" {
		return "", apperror.New(apperror.CodeValidationFailed, "Idempotency-Key header or idempotency_key field is required")
	}
	return idempKey, nil
}

func (h *Handler) parseActionContext(c *echo.Context) (identity.Actor, uuid.UUID, string, error) {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return identity.Actor{}, uuid.Nil, "", err
	}

	prvID, err := id.Parse(id.PrefixPreview, c.Param("preview_id"))
	if err != nil {
		return identity.Actor{}, uuid.Nil, "", err
	}

	var req struct {
		IdempotencyKey string `json:"idempotency_key"`
	}
	_ = c.Bind(&req)

	idempKey, err := extractIdempotencyKey(c, req.IdempotencyKey)
	if err != nil {
		return identity.Actor{}, uuid.Nil, "", err
	}

	return actor, prvID, idempKey, nil
}

type startRequestPayload struct {
	AppID          string `json:"app_id"`
	RevisionID     string `json:"revision_id"`
	IdempotencyKey string `json:"idempotency_key"`
}

// Start handles POST /v1/previews.
func (h *Handler) Start(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	var req startRequestPayload
	if err := c.Bind(&req); err != nil {
		return apperror.New(apperror.CodeValidationFailed, "invalid request body")
	}

	appID, err := id.Parse(id.PrefixApp, req.AppID)
	if err != nil {
		return err
	}

	revID, err := id.Parse(id.PrefixRevision, req.RevisionID)
	if err != nil {
		return err
	}

	idempKey, err := extractIdempotencyKey(c, req.IdempotencyKey)
	if err != nil {
		return err
	}

	op, err := h.svc.Start(c.Request().Context(), actor, StartCommand{
		AppID:          appID,
		RevisionID:     revID,
		IdempotencyKey: idempKey,
	})
	if err != nil {
		return err
	}

	return c.JSON(http.StatusAccepted, op.ToResponse())
}

// Inspect handles GET /v1/previews/:preview_id.
func (h *Handler) Inspect(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	prvID, err := id.Parse(id.PrefixPreview, c.Param("preview_id"))
	if err != nil {
		return err
	}

	resp, err := h.svc.Inspect(c.Request().Context(), actor, prvID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, resp)
}

// InspectByApp handles GET /v1/apps/:app_id/preview.
func (h *Handler) InspectByApp(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	resp, err := h.svc.InspectByAppID(c.Request().Context(), actor, appID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, resp)
}

type setRevisionRequestPayload struct {
	RevisionID     string `json:"revision_id"`
	IdempotencyKey string `json:"idempotency_key"`
}

// SetRevision handles PUT /v1/previews/:preview_id/target.
func (h *Handler) SetRevision(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	prvID, err := id.Parse(id.PrefixPreview, c.Param("preview_id"))
	if err != nil {
		return err
	}

	var req setRevisionRequestPayload
	if err := c.Bind(&req); err != nil {
		return apperror.New(apperror.CodeValidationFailed, "invalid request body")
	}

	revID, err := id.Parse(id.PrefixRevision, req.RevisionID)
	if err != nil {
		return err
	}

	idempKey, err := extractIdempotencyKey(c, req.IdempotencyKey)
	if err != nil {
		return err
	}

	op, err := h.svc.SetRevision(c.Request().Context(), actor, SetRevisionCommand{
		PreviewID:      prvID,
		RevisionID:     revID,
		IdempotencyKey: idempKey,
	})
	if err != nil {
		return err
	}

	return c.JSON(http.StatusAccepted, op.ToResponse())
}

// Reset handles POST /v1/previews/:preview_id/reset.
func (h *Handler) Reset(c *echo.Context) error {
	actor, prvID, idempKey, err := h.parseActionContext(c)
	if err != nil {
		return err
	}

	op, err := h.svc.Reset(c.Request().Context(), actor, ResetCommand{
		PreviewID:      prvID,
		IdempotencyKey: idempKey,
	})
	if err != nil {
		return err
	}

	return c.JSON(http.StatusAccepted, op.ToResponse())
}

// Restart handles POST /v1/previews/:preview_id/restart.
func (h *Handler) Restart(c *echo.Context) error {
	actor, prvID, idempKey, err := h.parseActionContext(c)
	if err != nil {
		return err
	}

	op, err := h.svc.Restart(c.Request().Context(), actor, RestartCommand{
		PreviewID:      prvID,
		IdempotencyKey: idempKey,
	})
	if err != nil {
		return err
	}

	return c.JSON(http.StatusAccepted, op.ToResponse())
}

// Stop handles POST /v1/previews/:preview_id/stop.
func (h *Handler) Stop(c *echo.Context) error {
	actor, prvID, idempKey, err := h.parseActionContext(c)
	if err != nil {
		return err
	}

	op, err := h.svc.Stop(c.Request().Context(), actor, StopCommand{
		PreviewID:      prvID,
		IdempotencyKey: idempKey,
	})
	if err != nil {
		return err
	}

	return c.JSON(http.StatusAccepted, op.ToResponse())
}
