package github

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/repositories"
)

// Config configures the GitHub App provider client.
type Config struct {
	AppID          int64
	PrivateKey     string
	InstallationID int64
	Token          string // personal access token fallback for local dev
	Organization   string
	BaseURL        string
	HTTPClient     *http.Client
}

// Client implements repositories.GitProvider for GitHub.
type Client struct {
	cfg        Config
	baseURL    string
	httpClient *http.Client
	org        string
}

// NewClient constructs a new managed GitHub client.
func NewClient(cfg Config) *Client {
	baseURL := strings.TrimRight(cfg.BaseURL, "/")
	if baseURL == "" {
		baseURL = "https://api.github.com"
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Second}
	}
	org := cfg.Organization
	if org == "" {
		org = "vibeeasy"
	}

	return &Client{
		cfg:        cfg,
		baseURL:    baseURL,
		httpClient: client,
		org:        org,
	}
}

type ghRepoResp struct {
	ID       int64  `json:"id"`
	FullName string `json:"full_name"`
	CloneURL string `json:"clone_url"`
}

type ghRefResp struct {
	Ref    string `json:"ref"`
	Object struct {
		SHA string `json:"sha"`
	} `json:"object"`
}

type ghCommitResp struct {
	SHA    string `json:"sha"`
	Commit struct {
		Message string `json:"message"`
		Author  struct {
			Name string `json:"name"`
			Date string `json:"date"`
		} `json:"author"`
	} `json:"commit"`
}

// EnsureRepository provisions or verifies a deterministic private managed repository for an app.
func (c *Client) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*repositories.ProviderRepository, error) {
	repoName := fmt.Sprintf("app-%s", appID.String())
	repoFullName := fmt.Sprintf("%s/%s", c.org, repoName)

	// 1. Check if repository already exists
	var existing ghRepoResp
	err := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s", repoFullName), nil, &existing)
	if err == nil {
		return &repositories.ProviderRepository{
			ID:            existing.FullName,
			CloneURL:      existing.CloneURL,
			DefaultBranch: repositories.DefaultBranch,
		}, nil
	}

	// 2. Create private repository in the VibeEasy organization
	createReq := map[string]any{
		"name":        repoName,
		"description": fmt.Sprintf("VibeEasy source storage for %s", appName),
		"private":     true,
		"auto_init":   true, // Creates initial commit on 'main'
	}
	var created ghRepoResp
	err = c.do(ctx, http.MethodPost, fmt.Sprintf("/orgs/%s/repos", c.org), createReq, &created)
	if err != nil {
		// Fallback to user repo endpoint if org fails or PAT belongs to user
		err = c.do(ctx, http.MethodPost, "/user/repos", createReq, &created)
		if err != nil {
			return nil, fmt.Errorf("create github repository %s: %w", repoFullName, err)
		}
	}

	// 3. Resolve main branch HEAD SHA
	var mainRef ghRefResp
	err = c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", created.FullName, repositories.DefaultBranch), nil, &mainRef)
	if err != nil {
		return nil, fmt.Errorf("resolve main branch ref: %w", err)
	}

	// 4. Create vibeeasy/dev branch pointing to main's initial commit
	branchReq := map[string]string{
		"ref": fmt.Sprintf("refs/heads/%s", repositories.DevelopmentBranch),
		"sha": mainRef.Object.SHA,
	}
	var devRef ghRefResp
	err = c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/refs", created.FullName), branchReq, &devRef)
	if err != nil {
		return nil, fmt.Errorf("create dev branch %s: %w", repositories.DevelopmentBranch, err)
	}

	return &repositories.ProviderRepository{
		ID:            created.FullName,
		CloneURL:      created.CloneURL,
		DefaultBranch: repositories.DefaultBranch,
	}, nil
}

// GetCommit fetches commit metadata.
func (c *Client) GetCommit(ctx context.Context, repoID, commitSHA string) (*repositories.CommitInfo, error) {
	var resp ghCommitResp
	err := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/commits/%s", repoID, commitSHA), nil, &resp)
	if err != nil {
		return nil, err
	}

	return &repositories.CommitInfo{
		SHA:       resp.SHA,
		Message:   resp.Commit.Message,
		Author:    resp.Commit.Author.Name,
		CreatedAt: resp.Commit.Author.Date,
	}, nil
}

// MergeBranch merges sourceBranch into targetBranch for production deployment.
func (c *Client) MergeBranch(ctx context.Context, repoID, sourceBranch, targetBranch string) (*repositories.CommitInfo, error) {
	mergeReq := map[string]string{
		"base":           targetBranch,
		"head":           sourceBranch,
		"commit_message": fmt.Sprintf("Merge %s into %s", sourceBranch, targetBranch),
	}
	var resp ghCommitResp
	err := c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/merges", repoID), mergeReq, &resp)
	if err != nil {
		return nil, fmt.Errorf("merge %s into %s: %w", sourceBranch, targetBranch, err)
	}

	return &repositories.CommitInfo{
		SHA:       resp.SHA,
		Message:   resp.Commit.Message,
		Author:    resp.Commit.Author.Name,
		CreatedAt: resp.Commit.Author.Date,
	}, nil
}

// GetInstallationToken returns a temporary token for Git operations.
func (c *Client) GetInstallationToken(ctx context.Context, repoID string) (string, error) {
	if c.cfg.Token != "" {
		return c.cfg.Token, nil
	}
	return "", apperror.Internal(fmt.Errorf("GitHub installation token generation requires GitHub App credentials"))
}

func (c *Client) do(ctx context.Context, method, path string, body any, out any) error {
	var bodyReader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return err
		}
		bodyReader = bytes.NewReader(data)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
	if err != nil {
		return err
	}

	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	if c.cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.cfg.Token)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return apperror.Internal(fmt.Errorf("github api request failed: %w", err))
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		respBytes, _ := io.ReadAll(resp.Body)
		if resp.StatusCode == http.StatusNotFound {
			return apperror.NotFound("github_resource", path)
		}
		if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
			return apperror.New(apperror.CodeUnauthorized, "github authentication failed")
		}
		return apperror.Internal(fmt.Errorf("github api %s returned %d: %s", path, resp.StatusCode, string(respBytes)))
	}

	if out != nil {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			return fmt.Errorf("decode github response: %w", err)
		}
	}

	return nil
}
