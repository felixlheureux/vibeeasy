package apps

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/platform/idempotency"
)

var slugRegex = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

// CreateAppCommand contains inputs for creating a new application.
type CreateAppCommand struct {
	Name           string `json:"name" validate:"required,min=1,max=100"`
	Slug           string `json:"slug" validate:"omitempty,min=3,max=50"`
	IdempotencyKey string `json:"-"`
}

// CreateAppResult wraps the created app and environment for idempotency caching.
type CreateAppResult struct {
	App         *App         `json:"app"`
	Environment *Environment `json:"environment"`
}

// RepositoryProvisioner defines the narrow capability needed by apps to guarantee source persistence exists.
type RepositoryProvisioner interface {
	EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) error
}

// RepositoryProvisionerFunc allows a standalone function to satisfy RepositoryProvisioner.
type RepositoryProvisionerFunc func(ctx context.Context, appID uuid.UUID, appName string) error

func (f RepositoryProvisionerFunc) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) error {
	return f(ctx, appID, appName)
}

// Service manages application entities and their environments.
type Service struct {
	db               *bun.DB
	idempotencyStore idempotency.Store
	clock            clock.Clock
	logSearcher      LogSearcher
	repoProvisioner  RepositoryProvisioner
}

// NewService creates an apps Service with required repository provisioner.
func NewService(db *bun.DB, repoProvisioner RepositoryProvisioner) *Service {
	if repoProvisioner == nil {
		panic("repoProvisioner is required for apps.Service")
	}
	return &Service{
		db:               db,
		idempotencyStore: idempotency.NewSQLStore(db),
		clock:            clock.New(),
		repoProvisioner:  repoProvisioner,
	}
}

// NewServiceWithStore creates an apps Service with custom store, clock, and repository provisioner.
func NewServiceWithStore(db *bun.DB, store idempotency.Store, clk clock.Clock, repoProvisioner RepositoryProvisioner) *Service {
	if repoProvisioner == nil {
		panic("repoProvisioner is required for apps.Service")
	}
	if clk == nil {
		clk = clock.New()
	}
	if store == nil {
		store = idempotency.NewSQLStore(db)
	}
	return &Service{
		db:               db,
		idempotencyStore: store,
		clock:            clk,
		repoProvisioner:  repoProvisioner,
	}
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

	name := strings.TrimSpace(cmd.Name)
	if name == "" {
		return nil, nil, apperror.Validation("name is required", map[string]string{"name": "must not be empty"})
	}
	if len(name) > 100 {
		return nil, nil, apperror.Validation("name must not exceed 100 characters", map[string]string{"name": "max length 100"})
	}

	slug := strings.TrimSpace(strings.ToLower(cmd.Slug))
	if slug == "" {
		slug = generateSlug(name)
	}

	if !slugRegex.MatchString(slug) {
		return nil, nil, apperror.Validation(
			"slug must contain only lowercase alphanumeric characters and hyphens",
			map[string]string{"slug": "invalid format"},
		)
	}

	params := idempotency.Params{
		WorkspaceID:      wspUUID,
		ActorID:          actor.ID,
		Action:           "apps.create",
		Key:              cmd.IdempotencyKey,
		TargetResourceID: slug,
		Payload: map[string]string{
			"name": name,
			"slug": slug,
		},
	}

	res, err := idempotency.Execute(ctx, s.db, s.idempotencyStore, s.clock, params, func(ctx context.Context, tx bun.Tx) (idempotency.Result[CreateAppResult], error) {
		appID, err := uuid.NewV7()
		if err != nil {
			return idempotency.Result[CreateAppResult]{}, apperror.Internal(err)
		}

		envID, err := uuid.NewV7()
		if err != nil {
			return idempotency.Result[CreateAppResult]{}, apperror.Internal(err)
		}

		now := s.clock.Now().UTC()
		app := &App{
			ID:          appID,
			WorkspaceID: wspUUID,
			Name:        name,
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

		_, err = tx.NewInsert().Model(app).Exec(ctx)
		if err != nil {
			return idempotency.Result[CreateAppResult]{}, database.Normalize(err)
		}

		_, err = tx.NewInsert().Model(env).Exec(ctx)
		if err != nil {
			return idempotency.Result[CreateAppResult]{}, database.Normalize(err)
		}

		return idempotency.Result[CreateAppResult]{
			Value: CreateAppResult{
				App:         app,
				Environment: env,
			},
			ResultType: "app",
			ResultID:   appID,
		}, nil
	})
	if err != nil {
		return nil, nil, err
	}

	if err := s.repoProvisioner.EnsureRepository(ctx, res.App.ID, res.App.Name); err != nil {
		return nil, nil, fmt.Errorf("provision application repository: %w", err)
	}

	return res.App, res.Environment, nil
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
	appPrefixed := id.Format(id.PrefixApp, app.ID)
	if err := identity.AuthorizeResourceAccess(actor, wspPrefixed, "app", appPrefixed); err != nil {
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

// EnvironmentHealth represents active serving status decoupled from latest in-flight deployment.
type EnvironmentHealth struct {
	Status              string  `json:"status"`
	AppID               string  `json:"app_id"`
	EnvironmentID       string  `json:"environment_id"`
	IsBusy              bool    `json:"is_busy"`
	ActiveDeploymentID  *string `json:"active_deployment_id,omitempty"`
	ActiveDeploymentURL *string `json:"active_deployment_url,omitempty"`
	LatestAttemptID     *string `json:"latest_attempt_id,omitempty"`
	LatestAttemptStatus *string `json:"latest_attempt_status,omitempty"`
	ActiveOperationID   *string `json:"active_operation_id,omitempty"`
}

// GetEnvironmentHealth computes the health of an environment, decoupling active serving deployment from the latest in-flight attempt.
func (s *Service) GetEnvironmentHealth(ctx context.Context, actor identity.Actor, envID uuid.UUID) (*EnvironmentHealth, error) {
	env, app, err := s.GetEnvironment(ctx, actor, envID)
	if err != nil {
		return nil, err
	}

	type depRecord struct {
		ID         uuid.UUID  `bun:"id,type:uuid"`
		Status     string     `bun:"status"`
		URL        *string    `bun:"url"`
		CreatedAt  time.Time  `bun:"created_at"`
		DeployedAt *time.Time `bun:"deployed_at"`
	}

	var activeDep depRecord
	err = s.db.NewSelect().
		Table("deployments").
		Column("id", "status", "url", "created_at", "deployed_at").
		Where("environment_id = ?", envID).
		Where("status = ?", "active").
		Order("deployed_at DESC").
		Limit(1).
		Scan(ctx, &activeDep)

	hasActive := (err == nil)

	var latestDep depRecord
	err = s.db.NewSelect().
		Table("deployments").
		Column("id", "status", "url", "created_at", "deployed_at").
		Where("environment_id = ?", envID).
		Order("created_at DESC").
		Limit(1).
		Scan(ctx, &latestDep)

	hasLatest := (err == nil)

	health := &EnvironmentHealth{
		AppID:         id.Format(id.PrefixApp, app.ID),
		EnvironmentID: id.Format(id.PrefixEnvironment, env.ID),
		IsBusy:        env.IsBusy,
	}

	if env.ActiveOperationID != nil {
		opStr := id.Format(id.PrefixOperation, *env.ActiveOperationID)
		health.ActiveOperationID = &opStr
	}

	if hasActive {
		activeIDStr := id.Format(id.PrefixDeployment, activeDep.ID)
		health.ActiveDeploymentID = &activeIDStr
		health.ActiveDeploymentURL = activeDep.URL
		health.Status = "healthy"
	} else if hasLatest && latestDep.Status == "failed" {
		health.Status = "unhealthy"
	} else {
		health.Status = "not_deployed"
	}

	if hasLatest {
		latestIDStr := id.Format(id.PrefixDeployment, latestDep.ID)
		health.LatestAttemptID = &latestIDStr
		health.LatestAttemptStatus = &latestDep.Status
	}

	return health, nil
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

// SetLogSearcher configures the log search capability provider for the apps service.
func (s *Service) SetLogSearcher(searcher LogSearcher) {
	s.logSearcher = searcher
}

// SearchLogs verifies app authorization and queries runtime logs through the configured log searcher.
func (s *Service) SearchLogs(ctx context.Context, actor identity.Actor, filter LogFilter) ([]LogEntry, error) {
	if strings.TrimSpace(filter.AppID) == "" {
		return nil, apperror.Validation("app_id is required", map[string]string{"app_id": "must not be empty"})
	}

	appUUID, err := id.Parse(id.PrefixApp, filter.AppID)
	if err != nil {
		return nil, err
	}

	// Verify actor authorization to this app
	_, err = s.Get(ctx, actor, appUUID)
	if err != nil {
		return nil, err
	}

	if s.logSearcher == nil {
		return nil, apperror.New(
			apperror.CodeProviderUnavailable,
			"runtime log aggregation is not configured (requires Cloudflare Workers Observability or Logpush pipeline)",
		)
	}

	if filter.Limit <= 0 {
		filter.Limit = 50
	}

	return s.logSearcher.SearchLogs(ctx, filter)
}
