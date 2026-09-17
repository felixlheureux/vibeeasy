package deployments

import (
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// DeployRequest payload for POST /v1/environments/:id/deploy.
type DeployRequest struct {
	ArtifactID string `json:"artifact_id" validate:"required"`
}

// Handler provides HTTP endpoints for deployments.
type Handler struct {
	svc *Service
}

// NewHandler constructs a deployments Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes binds deployment routes to the authenticated Echo group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	g.POST("/environments/:id/deploy", h.DeploySandbox)
	g.GET("/deployments/:id", h.Get)
}

// DeploySandbox handles POST /v1/environments/:id/deploy.
func (h *Handler) DeploySandbox(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	envID, err := id.Parse(id.PrefixEnvironment, c.Param("id"))
	if err != nil {
		return err
	}

	var req DeployRequest
	if err := c.Bind(&req); err != nil {
		return err
	}
	if err := c.Validate(&req); err != nil {
		return err
	}

	artID, err := id.Parse(id.PrefixArtifact, req.ArtifactID)
	if err != nil {
		return err
	}

	idemKey := c.Request().Header.Get("Idempotency-Key")

	cmd := DeploySandboxCommand{
		EnvironmentID:  envID,
		ArtifactID:     artID,
		IdempotencyKey: idemKey,
	}

	res, err := h.svc.DeploySandbox(c.Request().Context(), actor, cmd)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusAccepted, res)
}

// Get handles GET /v1/deployments/:id.
func (h *Handler) Get(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	depID, err := id.Parse(id.PrefixDeployment, c.Param("id"))
	if err != nil {
		return err
	}

	dep, err := h.svc.Get(c.Request().Context(), actor, depID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, dep.ToResponse())
}
