package repositories

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
)

// Service coordinates repository management.
type Service struct {
	db       *bun.DB
	provider GitProvider
}

// NewService creates a new repositories Service.
func NewService(db *bun.DB, provider GitProvider) *Service {
	if db == nil {
		panic("db is required for repositories.Service")
	}
	if provider == nil {
		panic("provider is required for repositories.Service")
	}
	return &Service{
		db:       db,
		provider: provider,
	}
}

// EnsureRepository provisions or recovers the managed Git repository for an app deterministically.
func (s *Service) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*Repository, error) {
	existing, err := s.GetByAppID(ctx, appID)
	if err == nil {
		return existing, nil
	}

	pRepo, err := s.provider.EnsureRepository(ctx, appID, appName)
	if err != nil {
		return nil, fmt.Errorf("ensure git repository: %w", err)
	}

	repo := &Repository{
		ID:                   uuid.New(),
		AppID:                appID,
		Provider:             ProviderGitHub,
		ProviderRepositoryID: pRepo.ID,
		DefaultBranch:        DefaultBranch,
		DevelopmentBranch:    DevelopmentBranch,
		CreatedAt:            time.Now(),
		UpdatedAt:            time.Now(),
	}

	_, err = s.db.NewInsert().
		Model(repo).
		On("CONFLICT (app_id) DO UPDATE").
		Set("provider_repository_id = EXCLUDED.provider_repository_id").
		Set("updated_at = EXCLUDED.updated_at").
		Exec(ctx)
	if err != nil {
		return nil, fmt.Errorf("insert repository: %w", err)
	}

	return repo, nil
}

// CreateRepository provisions a repository for an app (backward-compatible delegate to EnsureRepository).
func (s *Service) CreateRepository(ctx context.Context, appID uuid.UUID, appName, slug string) (*Repository, error) {
	return s.EnsureRepository(ctx, appID, appName)
}

// ProvisionerAdapter adapts repositories.Service to apps.RepositoryProvisioner.
type ProvisionerAdapter struct {
	svc *Service
}

func (a *ProvisionerAdapter) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) error {
	_, err := a.svc.EnsureRepository(ctx, appID, appName)
	return err
}

// AsProvisioner returns an apps.RepositoryProvisioner backed by this service.
func (s *Service) AsProvisioner() *ProvisionerAdapter {
	return &ProvisionerAdapter{svc: s}
}

// GetByAppID returns the repository for the given application.
func (s *Service) GetByAppID(ctx context.Context, appID uuid.UUID) (*Repository, error) {
	repo := new(Repository)
	err := s.db.NewSelect().
		Model(repo).
		Where("app_id = ?", appID).
		Scan(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, apperror.NotFound("repository", appID.String())
		}
		return nil, fmt.Errorf("select repository: %w", err)
	}
	return repo, nil
}

// MergeDevIntoMain merges the development branch into main for production deployment.
func (s *Service) MergeDevIntoMain(ctx context.Context, appID uuid.UUID) (*CommitInfo, error) {
	repo, err := s.GetByAppID(ctx, appID)
	if err != nil {
		return nil, err
	}

	return s.provider.MergeBranch(ctx, repo.ProviderRepositoryID, repo.DevelopmentBranch, repo.DefaultBranch)
}
