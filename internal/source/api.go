package source

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/labstack/echo/v5"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

// Handler handles HTTP requests for source workspaces.
type Handler struct {
	svc *Service
}

// NewHandler constructs a new source Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes binds source routes to the Echo router group.
func (h *Handler) RegisterRoutes(g *echo.Group) {
	// Primary routes: /v1/sources/:app_id/...
	sources := g.Group("/sources")
	sources.GET("/:app_id", h.GetWorkspace)
	sources.GET("/:app_id/revisions", h.ListRevisions)
	sources.GET("/:app_id/diff", h.DiffRevisions)
	sources.POST("/:app_id/changesets", h.ApplyChanges)
	sources.GET("/:app_id/revisions/:revision_id/files", h.GetFiles)
	sources.POST("/:app_id/revisions/:revision_id/search", h.SearchFiles)

	// App-scoped aliases: /v1/apps/:app_id/source/...
	appsGroup := g.Group("/apps/:app_id/source")
	appsGroup.GET("", h.GetWorkspace)
	appsGroup.GET("/revisions", h.ListRevisions)
	appsGroup.GET("/diff", h.DiffRevisions)
	appsGroup.POST("/changesets", h.ApplyChanges)
	appsGroup.GET("/revisions/:revision_id/files", h.GetFiles)
	appsGroup.POST("/revisions/:revision_id/search", h.SearchFiles)
}

// GetWorkspace handles GET /v1/sources/:app_id.
func (h *Handler) GetWorkspace(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	ws, err := h.svc.GetOrCreateWorkspace(c.Request().Context(), actor, appID)
	if err != nil {
		return err
	}

	var headRevFormatted *string
	if ws.HeadRevisionID != nil {
		formatted := id.Format(id.PrefixRevision, *ws.HeadRevisionID)
		headRevFormatted = &formatted
	}

	return c.JSON(http.StatusOK, map[string]any{
		"id":               id.Format(id.PrefixSource, ws.ID),
		"app_id":           id.Format(id.PrefixApp, ws.AppID),
		"workspace_id":     id.Format(id.PrefixWorkspace, ws.WorkspaceID),
		"head_revision_id": headRevFormatted,
		"created_at":       ws.CreatedAt,
		"updated_at":       ws.UpdatedAt,
	})
}

// ListRevisions handles GET /v1/sources/:app_id/revisions.
func (h *Handler) ListRevisions(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	limit := 50
	if limitStr := c.QueryParam("limit"); limitStr != "" {
		if parsed, err := strconv.Atoi(limitStr); err == nil && parsed > 0 {
			limit = parsed
		}
	}

	revisions, err := h.svc.History(c.Request().Context(), actor, appID, limit, nil)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, map[string]any{
		"revisions": revisions,
	})
}

// GetFiles handles GET /v1/sources/:app_id/revisions/:revision_id/files.
// If ?path= is supplied, reads file content. Otherwise lists files in the revision.
func (h *Handler) GetFiles(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	revID, err := id.Parse(id.PrefixRevision, c.Param("revision_id"))
	if err != nil {
		return err
	}

	filePath := c.QueryParam("path")
	if filePath != "" {
		fileResp, err := h.svc.Read(c.Request().Context(), actor, appID, filePath, &revID)
		if err != nil {
			return err
		}
		return c.JSON(http.StatusOK, fileResp)
	}

	files, err := h.svc.List(c.Request().Context(), actor, appID, &revID, "")
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, map[string]any{
		"revision_id": id.Format(id.PrefixRevision, revID),
		"files":       files,
	})
}

// SearchFiles handles POST /v1/sources/:app_id/revisions/:revision_id/search.
func (h *Handler) SearchFiles(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	revID, err := id.Parse(id.PrefixRevision, c.Param("revision_id"))
	if err != nil {
		return err
	}

	var req struct {
		Query      string `json:"query"`
		Regex      bool   `json:"regex"`
		PathPrefix string `json:"path_prefix"`
	}
	if err := c.Bind(&req); err != nil {
		return apperror.New(apperror.CodeValidationFailed, "invalid request body")
	}

	matches, err := h.svc.Search(c.Request().Context(), actor, appID, req.Query, &revID, req.PathPrefix)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, map[string]any{
		"revision_id": id.Format(id.PrefixRevision, revID),
		"matches":     matches,
	})
}

// ApplyChanges handles POST /v1/sources/:app_id/changesets.
func (h *Handler) ApplyChanges(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	idempotencyKey := c.Request().Header.Get("Idempotency-Key")

	var req struct {
		BaseRevisionID *string         `json:"base_revision_id"`
		IdempotencyKey string          `json:"idempotency_key"`
		Message        string          `json:"message"`
		Operations     []FileOperation `json:"operations"`
		Changes        []FileOperation `json:"changes"`
	}
	if err := c.Bind(&req); err != nil {
		return apperror.New(apperror.CodeValidationFailed, "invalid request payload")
	}

	if idempotencyKey == "" {
		idempotencyKey = req.IdempotencyKey
	}
	if strings.TrimSpace(idempotencyKey) == "" {
		return apperror.New(apperror.CodeValidationFailed, "Idempotency-Key header or idempotency_key body field is required")
	}

	var baseRevID *uuid.UUID
	if req.BaseRevisionID != nil && strings.TrimSpace(*req.BaseRevisionID) != "" {
		parsed, err := id.Parse(id.PrefixRevision, *req.BaseRevisionID)
		if err != nil {
			return err
		}
		baseRevID = &parsed
	}

	ops := req.Operations
	if len(ops) == 0 {
		ops = req.Changes
	}

	cmd := ApplyChangesCommand{
		AppID:          appID,
		BaseRevisionID: baseRevID,
		IdempotencyKey: idempotencyKey,
		Message:        req.Message,
		Operations:     ops,
	}

	rev, err := h.svc.ApplyChanges(c.Request().Context(), actor, cmd)
	if err != nil {
		return err
	}

	var parentFormatted *string
	if rev.ParentRevisionID != nil {
		formatted := id.Format(id.PrefixRevision, *rev.ParentRevisionID)
		parentFormatted = &formatted
	}

	return c.JSON(http.StatusCreated, map[string]any{
		"revision_id":        id.Format(id.PrefixRevision, rev.ID),
		"parent_revision_id": parentFormatted,
		"content_hash":       rev.ContentHash,
		"tree_digest":        rev.ContentHash,
		"storage_key":        rev.StorageKey,
		"message":            rev.Message,
		"created_at":         rev.CreatedAt,
	})
}

// DiffRevisions handles GET /v1/sources/:app_id/diff?from={rev_...}&to={rev_...}.
func (h *Handler) DiffRevisions(c *echo.Context) error {
	actor, err := identity.ActorFromContext(c.Request().Context())
	if err != nil {
		return err
	}

	appID, err := id.Parse(id.PrefixApp, c.Param("app_id"))
	if err != nil {
		return err
	}

	fromStr := c.QueryParam("from")
	toStr := c.QueryParam("to")

	if fromStr == "" || toStr == "" {
		return apperror.New(apperror.CodeValidationFailed, "both 'from' and 'to' query parameters are required")
	}

	fromRevID, err := id.Parse(id.PrefixRevision, fromStr)
	if err != nil {
		return err
	}

	toRevID, err := id.Parse(id.PrefixRevision, toStr)
	if err != nil {
		return err
	}

	diffResult, err := h.svc.Diff(c.Request().Context(), actor, appID, &fromRevID, toRevID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, diffResult)
}
