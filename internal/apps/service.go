package apps

import (
	"context"
	"database/sql"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
)

var slugRegex = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

// CreateAppCommand contains inputs for creating a new application.
type CreateAppCommand struct {
	Name string `json:"name" validate:"required,min=1,max=100"`
	Slug string `json:"slug" validate:"omitempty,min=3,max=50"`
}

// Service manages application entities and their environments.
type Service struct {
	db *bun.DB
}

// NewService creates an apps Service.
func NewService(db *bun.DB) *Service {
	return &Service{db: db}
}

// Create provisions a new app and its default 'sandbox' environment atomically.
func (s *Service) Create(ctx context.Context, actor identity.Actor, cmd CreateAppCommand) (*App, *Environment, error) {
	if actor.WorkspaceID == "" {
		return nil, nil, apperror.New(apperror.CodeUnauthorized, "active workspace required")
	}

	wspUUID, err := id.Parse(id.PrefixWorkspace, actor.WorkspaceID)
	if err != nil {
		return nil, nil, err
	}

	slug := strings.TrimSpace(strings.ToLower(cmd.Slug))
	if slug == "" {
		slug = generateSlug(cmd.Name)
	}

	if !slugRegex.MatchString(slug) {
		return nil, nil, apperror.New(
			apperror.CodeValidationFailed,
			"slug must contain only lowercase alphanumeric characters and hyphens",
		)
	}

	appID, err := uuid.NewV7()
	if err != nil {
		return nil, nil, apperror.Internal(err)
	}

	envID, err := uuid.NewV7()
	if err != nil {
		return nil, nil, apperror.Internal(err)
	}

	now := time.Now().UTC()
	app := &App{
		ID:          appID,
		WorkspaceID: wspUUID,
		Name:        strings.TrimSpace(cmd.Name),
		Slug:        slug,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	env := &Environment{
		ID:        envID,
		AppID:     appID,
		Name:      "sandbox",
		IsBusy:    false,
		CreatedAt: now,
		UpdatedAt: now,
	}

	err = database.RunInTx(ctx, s.db, func(ctx context.Context, tx bun.Tx) error {
		_, err := tx.NewInsert().Model(app).Exec(ctx)
		if err != nil {
			return database.Normalize(err)
		}

		_, err = tx.NewInsert().Model(env).Exec(ctx)
		if err != nil {
			return database.Normalize(err)
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}

	return app, env, nil
}

// List returns a cursor-paginated list of applications in the caller's workspace.
func (s *Service) List(ctx context.Context, actor identity.Actor, startingAfter string, limit int) ([]App, bool, error) {
	if actor.WorkspaceID == "" {
		return nil, false, apperror.New(apperror.CodeUnauthorized, "active workspace required")
	}

	wspUUID, err := id.Parse(id.PrefixWorkspace, actor.WorkspaceID)
	if err != nil {
		return nil, false, err
	}

	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}

	q := s.db.NewSelect().
		Model((*App)(nil)).
		Where("workspace_id = ?", wspUUID).
		Order("id ASC").
		Limit(limit + 1)

	if startingAfter != "" {
		afterUUID, err := id.Parse(id.PrefixApp, startingAfter)
		if err != nil {
			return nil, false, err
		}
		q.Where("id > ?", afterUUID)
	}

	var apps []App
	err = q.Scan(ctx, &apps)
	if err != nil {
		return nil, false, database.Normalize(err)
	}

	hasMore := false
	if len(apps) > limit {
		hasMore = true
		apps = apps[:limit]
	}

	return apps, hasMore, nil
}

// Get retrieves an application by ID after checking workspace authorization.
func (s *Service) Get(ctx context.Context, actor identity.Actor, appID uuid.UUID) (*App, error) {
	app := new(App)
	err := s.db.NewSelect().
		Model(app).
		Where("id = ?", appID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("app", id.Format(id.PrefixApp, appID))
		}
		return nil, database.Normalize(err)
	}

	wspPrefixed := id.Format(id.PrefixWorkspace, app.WorkspaceID)
	if err := identity.AuthorizeWorkspaceAccess(actor, wspPrefixed); err != nil {
		return nil, err
	}

	return app, nil
}

// GetEnvironment retrieves an environment by ID and parent app.
func (s *Service) GetEnvironment(ctx context.Context, actor identity.Actor, envID uuid.UUID) (*Environment, *App, error) {
	env := new(Environment)
	err := s.db.NewSelect().
		Model(env).
		Where("id = ?", envID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil, apperror.NotFound("environment", id.Format(id.PrefixEnvironment, envID))
		}
		return nil, nil, database.Normalize(err)
	}

	app, err := s.Get(ctx, actor, env.AppID)
	if err != nil {
		return nil, nil, err
	}

	return env, app, nil
}

// GetEnvironmentByName returns an environment belonging to an app by its name.
func (s *Service) GetEnvironmentByName(ctx context.Context, actor identity.Actor, appID uuid.UUID, name string) (*Environment, error) {
	_, err := s.Get(ctx, actor, appID)
	if err != nil {
		return nil, err
	}

	env := new(Environment)
	err = s.db.NewSelect().
		Model(env).
		Where("app_id = ? AND name = ?", appID, name).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("environment", name)
		}
		return nil, database.Normalize(err)
	}

	return env, nil
}

func generateSlug(name string) string {
	lower := strings.ToLower(strings.TrimSpace(name))
	reg := regexp.MustCompile(`[^a-z0-9]+`)
	slug := reg.ReplaceAllString(lower, "-")
	slug = strings.Trim(slug, "-")
	if len(slug) < 3 {
		slug = slug + "-app"
	}
	if len(slug) > 50 {
		slug = slug[:50]
	}
	return slug
}
