package repositories

import (
	"context"

	"github.com/google/uuid"
)

// GitProvider abstracts Git provider operations (e.g., GitHub).
type GitProvider interface {
	EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*ProviderRepository, error)
	GetCommit(ctx context.Context, repoID, commitSHA string) (*CommitInfo, error)
	MergeBranch(ctx context.Context, repoID, sourceBranch, targetBranch string) (*CommitInfo, error)
	GetInstallationToken(ctx context.Context, repoID string) (string, error)
}

// ProviderRepository holds metadata returned by GitProvider on repo creation.
type ProviderRepository struct {
	ID            string
	CloneURL      string
	DefaultBranch string
}

// CommitInfo holds metadata about a Git commit.
type CommitInfo struct {
	SHA       string
	Message   string
	Author    string
	CreatedAt string
}

// FakeGitProvider implements GitProvider for in-memory and testing environments.
type FakeGitProvider struct {
	Repos   map[string]*ProviderRepository
	Commits map[string]*CommitInfo
}

// NewFakeProvider constructs an in-memory GitProvider for tests.
func NewFakeProvider() *FakeGitProvider {
	return &FakeGitProvider{
		Repos:   make(map[string]*ProviderRepository),
		Commits: make(map[string]*CommitInfo),
	}
}

func (f *FakeGitProvider) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*ProviderRepository, error) {
	repoID := "vibeeasy/app-" + appID.String()
	if r, ok := f.Repos[repoID]; ok {
		return r, nil
	}
	r := &ProviderRepository{
		ID:            repoID,
		CloneURL:      "https://github.com/" + repoID + ".git",
		DefaultBranch: DefaultBranch,
	}
	f.Repos[repoID] = r
	return r, nil
}

func (f *FakeGitProvider) GetCommit(ctx context.Context, repoID, commitSHA string) (*CommitInfo, error) {
	if c, ok := f.Commits[commitSHA]; ok {
		return c, nil
	}
	return &CommitInfo{
		SHA:       commitSHA,
		Message:   "Test commit",
		Author:    "VibeEasy Agent",
		CreatedAt: "2026-09-19T00:00:00Z",
	}, nil
}

func (f *FakeGitProvider) MergeBranch(ctx context.Context, repoID, sourceBranch, targetBranch string) (*CommitInfo, error) {
	c := &CommitInfo{
		SHA:       "merge-" + sourceBranch + "-to-" + targetBranch + "-sha",
		Message:   "Merge " + sourceBranch + " into " + targetBranch,
		Author:    "VibeEasy Release",
		CreatedAt: "2026-09-19T00:00:00Z",
	}
	f.Commits[c.SHA] = c
	return c, nil
}

func (f *FakeGitProvider) GetInstallationToken(ctx context.Context, repoID string) (string, error) {
	return "mock-gh-installation-token", nil
}
