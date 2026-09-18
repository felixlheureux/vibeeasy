package apps

import (
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	platformHTTP "github.com/vibeeasy/platform/internal/platform/http"
)

// Handler exposes HTTP REST endpoints for apps.
type Handler struct {
	svc *Service
}

// NewHandler creates an apps HTTP Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes binds app endpoints to the authenticated router group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	g.POST("/apps", h.Create)
	g.GET("/apps", h.List)
	g.GET("/apps/:id", h.Get)
	g.GET("/environments/:id", h.GetEnvironment)
}

// Create handles POST /v1/apps.
func (h *Handler) Create(c *echo.Context) error {
	var cmd CreateAppCommand
	if err := c.Bind(&cmd); err != nil {
		return err
	}

	if err := c.Validate(&cmd); err != nil {
		return err
	}

	cmd.IdempotencyKey = c.Request().Header.Get("Idempotency-Key")

	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	app, env, err := h.svc.Create(c.Request().Context(), actor, cmd)
	if err != nil {
		return err
	}

	appResp := app.ToResponse()
	if env != nil {
		envResp := env.ToResponse()
		appResp.DefaultEnvironment = &envResp
	}

	return c.JSON(http.StatusCreated, appResp)
}

// List handles GET /v1/apps.
func (h *Handler) List(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	pagination := platformHTTP.ParsePagination(c)
	apps, hasMore, err := h.svc.List(c.Request().Context(), actor, pagination.StartingAfter, pagination.Limit)
	if err != nil {
		return err
	}

	resps := make([]AppResponse, len(apps))
	for i, a := range apps {
		resps[i] = a.ToResponse()
	}

	return c.JSON(http.StatusOK, platformHTTP.NewListEnvelope(resps, hasMore, "/v1/apps"))
}

// Get handles GET /v1/apps/:id.
func (h *Handler) Get(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("id"))
	if err != nil {
		return err
	}

	app, err := h.svc.Get(c.Request().Context(), actor, appID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, app.ToResponse())
}

// GetEnvironment handles GET /v1/environments/:id.
func (h *Handler) GetEnvironment(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	envID, err := id.Parse(id.PrefixEnvironment, c.Param("id"))
	if err != nil {
		return err
	}

	env, _, err := h.svc.GetEnvironment(c.Request().Context(), actor, envID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, env.ToResponse())
}
