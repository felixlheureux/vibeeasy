package artifacts

import (
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// ArtifactResponse is the public Stripe-like JSON representation.
type ArtifactResponse struct {
	ID              string         `json:"id"`
	Object          string         `json:"object"`
	WorkspaceID     string         `json:"workspace_id"`
	AppID           string         `json:"app_id"`
	SHA256          string         `json:"sha256"`
	ByteSize        int64          `json:"byte_size"`
	SizeBytes       int64          `json:"size_bytes"`
	ManifestVersion int            `json:"manifest_version"`
	Manifest        map[string]any `json:"manifest"`
	Status          string         `json:"status"`
	CreatedAt       time.Time      `json:"created_at"`
	FinalizedAt     *time.Time     `json:"finalized_at,omitempty"`
}

// FormatResponse formats an Artifact entity into its public API shape.
func FormatResponse(a *Artifact) ArtifactResponse {
	return ArtifactResponse{
		ID:              id.Format(id.PrefixArtifact, a.ID),
		Object:          "artifact",
		WorkspaceID:     id.Format(id.PrefixWorkspace, a.WorkspaceID),
		AppID:           id.Format(id.PrefixApp, a.AppID),
		SHA256:          a.SHA256,
		ByteSize:        a.ByteSize,
		SizeBytes:       a.ByteSize,
		ManifestVersion: a.ManifestVersion,
		Manifest:        a.Manifest,
		Status:          a.Status,
		CreatedAt:       a.CreatedAt,
		FinalizedAt:     a.FinalizedAt,
	}
}

// Handler provides HTTP endpoints for artifacts.
type Handler struct {
	svc *Service
}

// NewHandler constructs an artifacts Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes binds artifact endpoints to the authenticated Echo group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	g.POST("/artifacts", h.Upload)
	g.GET("/artifacts/:id", h.Get)
}

// Upload handles streaming archive uploads (POST /v1/artifacts).
func (h *Handler) Upload(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appIDStr := c.QueryParam("app_id")
	if appIDStr == "" {
		appIDStr = c.FormValue("app_id")
	}
	if appIDStr == "" {
		return apperror.New(apperror.CodeValidationFailed, "app_id query param or form value is required")
	}

	appID, err := id.Parse(id.PrefixApp, appIDStr)
	if err != nil {
		return err
	}

	var reader io.Reader
	contentType := c.Request().Header.Get("Content-Type")

	if strings.HasPrefix(contentType, "multipart/form-data") {
		file, err := c.FormFile("file")
		if err != nil {
			return apperror.New(apperror.CodeValidationFailed, "missing file in multipart form")
		}
		src, err := file.Open()
		if err != nil {
			return apperror.Internal(err)
		}
		defer src.Close()
		reader = src
	} else {
		reader = c.Request().Body
	}

	artifact, err := h.svc.Upload(c.Request().Context(), actor, appID, reader)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusCreated, FormatResponse(artifact))
}

// Get handles GET /v1/artifacts/:id.
func (h *Handler) Get(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	artifactID, err := id.Parse(id.PrefixArtifact, c.Param("id"))
	if err != nil {
		return err
	}

	artifact, err := h.svc.Get(c.Request().Context(), actor, artifactID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, FormatResponse(artifact))
}
