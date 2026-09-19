package repositories

import (
	"context"
)

// GitProvider abstracts Git provider operations (e.g., GitHub).
type GitProvider interface {
	CreateRepository(ctx context.Context, appName, slug string) (*ProviderRepository, error)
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
