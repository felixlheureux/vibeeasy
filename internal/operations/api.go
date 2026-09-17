package operations

import (
	"net/http"

	"github.com/labstack/echo/v5"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Handler exposes HTTP REST endpoints for operations.
type Handler struct {
	svc *Service
}

// NewHandler constructs an operations Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes binds operations routes to the authenticated Echo group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	g.GET("/operations/:id", h.Get)
	g.GET("/operations/:id/steps", h.GetSteps)
	g.POST("/operations/:id/cancel", h.Cancel)
}

// Get handles GET /v1/operations/:id.
func (h *Handler) Get(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	opID, err := id.Parse(id.PrefixOperation, c.Param("id"))
	if err != nil {
		return err
	}

	op, err := h.svc.Get(c.Request().Context(), actor, opID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, op.ToResponse())
}

// GetSteps handles GET /v1/operations/:id/steps.
func (h *Handler) GetSteps(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	opID, err := id.Parse(id.PrefixOperation, c.Param("id"))
	if err != nil {
		return err
	}

	steps, err := h.svc.GetSteps(c.Request().Context(), actor, opID)
	if err != nil {
		return err
	}

	resps := make([]OperationStepResponse, len(steps))
	for i, s := range steps {
		resps[i] = s.ToResponse()
	}

	return c.JSON(http.StatusOK, platformHTTP.NewListEnvelope(resps, false, c.Request().URL.Path))
}

// Cancel handles POST /v1/operations/:id/cancel.
func (h *Handler) Cancel(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	opID, err := id.Parse(id.PrefixOperation, c.Param("id"))
	if err != nil {
		return err
	}

	err = h.svc.Cancel(c.Request().Context(), actor, opID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, map[string]any{
		"status": "cancellation_requested",
	})
}
