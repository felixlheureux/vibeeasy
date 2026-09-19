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
	return &Service{
		db:       db,
		provider: provider,
	}
}

// CreateRepository provisions a repository for an app.
func (s *Service) CreateRepository(ctx context.Context, appID uuid.UUID, appName, slug string) (*Repository, error) {
	var provRepoID string
	if s.provider != nil {
		pRepo, err := s.provider.CreateRepository(ctx, appName, slug)
		if err != nil {
			return nil, fmt.Errorf("create git repository: %w", err)
		}
		provRepoID = pRepo.ID
	} else {
		provRepoID = fmt.Sprintf("vibeeasy/%s", slug)
	}

	repo := &Repository{
		ID:                   uuid.New(),
		AppID:                appID,
		Provider:             ProviderGitHub,
		ProviderRepositoryID: provRepoID,
		DefaultBranch:        DefaultBranch,
		DevelopmentBranch:    DevelopmentBranch,
		CreatedAt:            time.Now(),
		UpdatedAt:            time.Now(),
	}

	_, err := s.db.NewInsert().Model(repo).Exec(ctx)
	if err != nil {
		return nil, fmt.Errorf("insert repository: %w", err)
	}

	return repo, nil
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

	if s.provider == nil {
		// Mock commit for testing when provider is nil
		return &CommitInfo{
			SHA:     "mock-sha-dev-to-main",
			Message: "Merge vibeeasy/dev into main",
		}, nil
	}

	return s.provider.MergeBranch(ctx, repo.ProviderRepositoryID, repo.DevelopmentBranch, repo.DefaultBranch)
}
