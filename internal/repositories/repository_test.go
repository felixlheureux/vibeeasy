package repositories_test

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/repositories"
)

type mockGitProvider struct {
	createdAppName string
	createdAppID   uuid.UUID
}

func (m *mockGitProvider) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*repositories.ProviderRepository, error) {
	m.createdAppName = appName
	m.createdAppID = appID
	repoID := "vibeeasy/app-" + appID.String()
	return &repositories.ProviderRepository{
		ID:            repoID,
		CloneURL:      "https://github.com/" + repoID + ".git",
		DefaultBranch: "main",
	}, nil
}

func (m *mockGitProvider) GetCommit(ctx context.Context, repoID, commitSHA string) (*repositories.CommitInfo, error) {
	return &repositories.CommitInfo{
		SHA:     commitSHA,
		Message: "Test commit",
		Author:  "agent",
	}, nil
}

func (m *mockGitProvider) MergeBranch(ctx context.Context, repoID, sourceBranch, targetBranch string) (*repositories.CommitInfo, error) {
	return &repositories.CommitInfo{
		SHA:     "merged-sha-abc1234",
		Message: "Merge " + sourceBranch + " into " + targetBranch,
	}, nil
}

func (m *mockGitProvider) GetInstallationToken(ctx context.Context, repoID string) (string, error) {
	return "mock-token-xyz", nil
}

func TestRepository_ModelAndPrefix(t *testing.T) {
	repoID := uuid.New()
	appID := uuid.New()

	repo := &repositories.Repository{
		ID:                   repoID,
		AppID:                appID,
		Provider:             repositories.ProviderGitHub,
		ProviderRepositoryID: "vibeeasy/app-123",
		DefaultBranch:        repositories.DefaultBranch,
		DevelopmentBranch:    repositories.DevelopmentBranch,
	}

	pubID := repo.PublicID()
	if expected := id.Format(id.PrefixRepository, repoID); pubID != expected {
		t.Fatalf("expected public ID %s, got %s", expected, pubID)
	}

	resp := repo.ToResponse()
	if resp.ID != pubID {
		t.Fatalf("expected response ID %s, got %s", pubID, resp.ID)
	}
	if resp.Provider != "github" {
		t.Fatalf("expected provider github, got %s", resp.Provider)
	}
	if resp.DevelopmentBranch != "vibeeasy/dev" {
		t.Fatalf("expected development branch vibeeasy/dev, got %s", resp.DevelopmentBranch)
	}
}

func TestMockGitProvider(t *testing.T) {
	ctx := context.Background()
	mock := &mockGitProvider{}
	appID := uuid.New()

	repo, err := mock.EnsureRepository(ctx, appID, "Test App")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	expectedID := "vibeeasy/app-" + appID.String()
	if repo.ID != expectedID {
		t.Fatalf("unexpected repo ID: %s, expected %s", repo.ID, expectedID)
	}

	commit, err := mock.MergeBranch(ctx, repo.ID, "vibeeasy/dev", "main")
	if err != nil {
		t.Fatalf("unexpected merge error: %v", err)
	}
	if commit.SHA != "merged-sha-abc1234" {
		t.Fatalf("unexpected commit SHA: %s", commit.SHA)
	}
}

func TestFakeGitProvider(t *testing.T) {
	ctx := context.Background()
	fake := repositories.NewFakeProvider()
	appID := uuid.New()

	repo, err := fake.EnsureRepository(ctx, appID, "Fake App")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	expectedID := "vibeeasy/app-" + appID.String()
	if repo.ID != expectedID {
		t.Fatalf("unexpected repo ID: %s, expected %s", repo.ID, expectedID)
	}

	commit, err := fake.MergeBranch(ctx, repo.ID, "vibeeasy/dev", "main")
	if err != nil {
		t.Fatalf("unexpected merge error: %v", err)
	}
	if commit.SHA == "" {
		t.Fatal("expected non-empty commit SHA")
	}

	token, err := fake.GetInstallationToken(ctx, repo.ID)
	if err != nil {
		t.Fatalf("unexpected token error: %v", err)
	}
	if token == "" {
		t.Fatal("expected non-empty token")
	}
}
