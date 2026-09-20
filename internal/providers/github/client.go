package github

import (
	"bytes"
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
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

	tokenMu    sync.Mutex
	tokenCache map[string]cachedToken
}

type cachedToken struct {
	token     string
	expiresAt time.Time
}

// NewClient constructs a new managed GitHub client.
func NewClient(cfg Config) *Client {
	baseURL := strings.TrimRight(cfg.BaseURL, "/")
	if baseURL == "" {
		baseURL = "https://api.github.com"
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 45 * time.Second}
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
		tokenCache: make(map[string]cachedToken),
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
	Tree struct {
		SHA string `json:"sha"`
	} `json:"tree"`
}

type ghInstallationTokenResp struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expires_at"`
}

// EnsureRepository provisions or verifies a deterministic private managed repository for an app,
// ensuring the starter application files are initialized on main and mirrored on vibeeasy/dev.
func (c *Client) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*repositories.ProviderRepository, error) {
	repoName := fmt.Sprintf("app-%s", appID.String())
	repoFullName := fmt.Sprintf("%s/%s", c.org, repoName)

	// 1. Check if repository already exists
	var existing ghRepoResp
	err := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s", repoFullName), nil, &existing)
	if err == nil {
		// Verify if vibeeasy/dev branch already exists (idempotent check)
		var devRef ghRefResp
		devErr := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", existing.FullName, repositories.DevelopmentBranch), nil, &devRef)
		if devErr == nil && devRef.Object.SHA != "" {
			// Repository already fully initialized, do nothing destructive
			return &repositories.ProviderRepository{
				ID:            existing.FullName,
				CloneURL:      existing.CloneURL,
				DefaultBranch: repositories.DefaultBranch,
			}, nil
		}
		repoFullName = existing.FullName
	} else {
		if !isNotFound(err) {
			return nil, fmt.Errorf("check github repository %s: %w", repoFullName, err)
		}

		// 2. Create private repository in the organization (without auto_init to control initial commits)
		createReq := map[string]any{
			"name":        repoName,
			"description": fmt.Sprintf("VibeEasy source storage for %s", appName),
			"private":     true,
			"auto_init":   false,
		}
		var created ghRepoResp
		err = c.do(ctx, http.MethodPost, fmt.Sprintf("/orgs/%s/repos", c.org), createReq, &created)
		if err != nil {
			return nil, fmt.Errorf("create github repository %s: %w", repoFullName, err)
		}
		repoFullName = created.FullName
	}

	// 3. Establish initial commit on main if branch does not exist yet.
	// GitHub Contents API PUT /contents/<path> is the documented way to initialize an empty repository.
	var mainRef ghRefResp
	err = c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DefaultBranch), nil, &mainRef)
	if err != nil {
		if !isNotFound(err) {
			return nil, fmt.Errorf("check main branch ref: %w", err)
		}

		initContentReq := map[string]any{
			"message": "Initial commit",
			"content": base64.StdEncoding.EncodeToString([]byte(fmt.Sprintf("# %s\n\nVibeEasy application repository.\n", appName))),
			"branch":  repositories.DefaultBranch,
		}
		err = c.do(ctx, http.MethodPut, fmt.Sprintf("/repos/%s/contents/README.md", repoFullName), initContentReq, nil)
		if err != nil {
			return nil, fmt.Errorf("initialize repository README on main: %w", err)
		}

		err = c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DefaultBranch), nil, &mainRef)
		if err != nil {
			return nil, fmt.Errorf("resolve main branch ref after initialization: %w", err)
		}
	}

	// 4. Resolve main commit details
	var mainCommit ghCommitResp
	err = c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/commits/%s", repoFullName, mainRef.Object.SHA), nil, &mainCommit)
	if err != nil {
		return nil, fmt.Errorf("resolve main commit details: %w", err)
	}

	starterCommitSHA := mainRef.Object.SHA
	// If main does not yet have the bootstrap starter commit, build and apply it
	if mainCommit.Commit.Message != "Bootstrap VibeEasy starter application" {
		baseTreeSHA := mainCommit.Tree.SHA

		// 5. Construct starter application tree using Git Data API
		starterFiles, err := StarterFiles()
		if err != nil {
			return nil, fmt.Errorf("load starter application files: %w", err)
		}

		type treeEntry struct {
			Path string `json:"path"`
			Mode string `json:"mode"`
			Type string `json:"type"`
			SHA  string `json:"sha"`
		}
		var treeEntries []treeEntry

		for relPath, content := range starterFiles {
			blobReq := map[string]string{
				"content":  base64.StdEncoding.EncodeToString(content),
				"encoding": "base64",
			}
			var blobResp struct {
				SHA string `json:"sha"`
			}
			err = c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/blobs", repoFullName), blobReq, &blobResp)
			if err != nil {
				return nil, fmt.Errorf("create git blob for %s: %w", relPath, err)
			}
			treeEntries = append(treeEntries, treeEntry{
				Path: relPath,
				Mode: "100644",
				Type: "blob",
				SHA:  blobResp.SHA,
			})
		}

		type ghTreeResp struct {
			SHA string `json:"sha"`
		}
		treeReq := map[string]any{
			"base_tree": baseTreeSHA,
			"tree":      treeEntries,
		}
		var newTree ghTreeResp
		err = c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/trees", repoFullName), treeReq, &newTree)
		if err != nil {
			return nil, fmt.Errorf("create git tree for starter application: %w", err)
		}

		// 6. Create starter commit with initial commit as parent
		type ghCreateCommitResp struct {
			SHA string `json:"sha"`
		}
		commitReq := map[string]any{
			"message": "Bootstrap VibeEasy starter application",
			"tree":    newTree.SHA,
			"parents": []string{mainRef.Object.SHA},
		}
		var starterCommit ghCreateCommitResp
		err = c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/commits", repoFullName), commitReq, &starterCommit)
		if err != nil {
			return nil, fmt.Errorf("create starter commit: %w", err)
		}

		// 7. Update main branch to point at starter commit
		updateMainReq := map[string]any{
			"sha":   starterCommit.SHA,
			"force": true,
		}
		err = c.do(ctx, http.MethodPatch, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DefaultBranch), updateMainReq, nil)
		if err != nil {
			return nil, fmt.Errorf("update main branch to starter commit: %w", err)
		}
		starterCommitSHA = starterCommit.SHA
	}

	// 8. Create or update vibeeasy/dev branch pointing to exact starterCommitSHA
	branchReq := map[string]string{
		"ref": fmt.Sprintf("refs/heads/%s", repositories.DevelopmentBranch),
		"sha": starterCommitSHA,
	}
	var devRef ghRefResp
	err = c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/refs", repoFullName), branchReq, &devRef)
	if err != nil {
		// If ref already exists (422), update it via PATCH
		patchDevReq := map[string]any{
			"sha":   starterCommitSHA,
			"force": true,
		}
		patchErr := c.do(ctx, http.MethodPatch, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DevelopmentBranch), patchDevReq, nil)
		if patchErr != nil {
			return nil, fmt.Errorf("patch dev branch ref to starter commit: %w", patchErr)
		}
	}

	// Verify dev branch ref points to expected starterCommitSHA
	var verifiedDevRef ghRefResp
	err = c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DevelopmentBranch), nil, &verifiedDevRef)
	if err != nil {
		return nil, fmt.Errorf("verify dev branch ref: %w", err)
	}
	if verifiedDevRef.Object.SHA != starterCommitSHA {
		return nil, fmt.Errorf("dev branch ref SHA mismatch: got %s, expected %s", verifiedDevRef.Object.SHA, starterCommitSHA)
	}

	return &repositories.ProviderRepository{
		ID:            repoFullName,
		CloneURL:      fmt.Sprintf("https://github.com/%s.git", repoFullName),
		DefaultBranch: repositories.DefaultBranch,
	}, nil
}

// DeleteRepository permanently deletes a GitHub repository (used by E2E test cleanup).
func (c *Client) DeleteRepository(ctx context.Context, repoFullName string) error {
	return c.do(ctx, http.MethodDelete, fmt.Sprintf("/repos/%s", repoFullName), nil, nil)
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

	if c.cfg.AppID == 0 || c.cfg.PrivateKey == "" || c.cfg.InstallationID == 0 {
		return "", apperror.Internal(errors.New("github credentials missing: provide GITHUB_TOKEN or (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_INSTALLATION_ID)"))
	}

	c.tokenMu.Lock()
	defer c.tokenMu.Unlock()

	cacheKey := repoID
	if entry, ok := c.tokenCache[cacheKey]; ok && time.Now().Add(5*time.Minute).Before(entry.expiresAt) {
		return entry.token, nil
	}

	jwtStr, err := SignGitHubAppJWT(c.cfg.AppID, c.cfg.PrivateKey, time.Now())
	if err != nil {
		return "", fmt.Errorf("sign github app jwt: %w", err)
	}

	tokenURL := fmt.Sprintf("%s/app/installations/%d/access_tokens", c.baseURL, c.cfg.InstallationID)
	var scopedData []byte
	if repoID != "" {
		repoShortName := repoID
		if idx := strings.LastIndex(repoID, "/"); idx != -1 {
			repoShortName = repoID[idx+1:]
		}
		scopedBody := map[string]any{
			"repositories": []string{repoShortName},
			"permissions": map[string]string{
				"contents": "write",
			},
		}
		var err error
		scopedData, err = json.Marshal(scopedBody)
		if err != nil {
			return "", fmt.Errorf("marshal scoped token request: %w", err)
		}
	}

	maxAttempts := 5
	delay := 1500 * time.Millisecond
	var lastResp *http.Response

	for attempt := 1; attempt <= maxAttempts; attempt++ {
		var reqReader io.Reader
		if len(scopedData) > 0 {
			reqReader = bytes.NewReader(scopedData)
		}

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, tokenURL, reqReader)
		if err != nil {
			return "", fmt.Errorf("create installation token request: %w", err)
		}
		req.Header.Set("Accept", "application/vnd.github+json")
		req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
		req.Header.Set("Authorization", "Bearer "+jwtStr)
		if len(scopedData) > 0 {
			req.Header.Set("Content-Type", "application/json")
		}

		resp, err := c.httpClient.Do(req)
		if err != nil {
			return "", apperror.Internal(fmt.Errorf("request installation token: %w", err))
		}

		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode == http.StatusServiceUnavailable {
			lastResp = resp
			resp.Body.Close()
			if attempt < maxAttempts {
				select {
				case <-ctx.Done():
					return "", ctx.Err()
				case <-time.After(delay):
					delay = min(delay*2, 10*time.Second)
					continue
				}
			}
		}

		lastResp = resp
		break
	}

	if lastResp == nil {
		return "", apperror.Internal(errors.New("installation token request produced no response"))
	}
	defer lastResp.Body.Close()

	if lastResp.StatusCode >= 400 {
		respBytes, _ := io.ReadAll(lastResp.Body)
		return "", apperror.Internal(fmt.Errorf("installation token request returned %d: %s", lastResp.StatusCode, string(respBytes)))
	}

	var tokResp ghInstallationTokenResp
	if err := json.NewDecoder(lastResp.Body).Decode(&tokResp); err != nil {
		return "", fmt.Errorf("decode installation token response: %w", err)
	}

	c.tokenCache[cacheKey] = cachedToken{
		token:     tokResp.Token,
		expiresAt: tokResp.ExpiresAt,
	}
	return tokResp.Token, nil
}

// SignGitHubAppJWT signs an RS256 JWT for GitHub App authentication conforming to GitHub's specification:
// alg=RS256, iat=now-60s (clock-drift offset), exp<=now+10m, iss=AppID.
func SignGitHubAppJWT(appID int64, privateKeyPEM string, now time.Time) (string, error) {
	block, _ := pem.Decode([]byte(privateKeyPEM))
	if block == nil {
		return "", errors.New("failed to parse PEM block from private key")
	}

	var privKey *rsa.PrivateKey
	if k, err := x509.ParsePKCS1PrivateKey(block.Bytes); err == nil {
		privKey = k
	} else if kInterface, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		if kRSA, ok := kInterface.(*rsa.PrivateKey); ok {
			privKey = kRSA
		}
	}
	if privKey == nil {
		return "", errors.New("private key must be RSA PKCS#1 or PKCS#8")
	}

	headerJSON := `{"alg":"RS256","typ":"JWT"}`
	headerB64 := base64.RawURLEncoding.EncodeToString([]byte(headerJSON))

	payloadMap := map[string]any{
		"iat": now.Add(-60 * time.Second).Unix(),
		"exp": now.Add(10 * time.Minute).Unix(),
		"iss": fmt.Sprintf("%d", appID),
	}
	payloadBytes, err := json.Marshal(payloadMap)
	if err != nil {
		return "", err
	}
	payloadB64 := base64.RawURLEncoding.EncodeToString(payloadBytes)

	signingInput := headerB64 + "." + payloadB64
	hasher := sha256.New()
	hasher.Write([]byte(signingInput))
	hashed := hasher.Sum(nil)

	sig, err := rsa.SignPKCS1v15(rand.Reader, privKey, crypto.SHA256, hashed)
	if err != nil {
		return "", fmt.Errorf("sign jwt with rsa: %w", err)
	}
	sigB64 := base64.RawURLEncoding.EncodeToString(sig)

	return signingInput + "." + sigB64, nil
}

func (c *Client) do(ctx context.Context, method, path string, body any, out any) error {
	var bodyData []byte
	if body != nil {
		var err error
		bodyData, err = json.Marshal(body)
		if err != nil {
			return err
		}
	}

	maxAttempts := 5
	delay := 1500 * time.Millisecond
	var lastResp *http.Response

	for attempt := 1; attempt <= maxAttempts; attempt++ {
		var bodyReader io.Reader
		if len(bodyData) > 0 {
			bodyReader = bytes.NewReader(bodyData)
		}

		req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
		if err != nil {
			return err
		}

		req.Header.Set("Accept", "application/vnd.github+json")
		req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
		if len(bodyData) > 0 {
			req.Header.Set("Content-Type", "application/json")
		}

		// Attach authentication: either explicit PAT or cached App installation token
		token, err := c.GetInstallationToken(ctx, "")
		if err == nil && token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}

		resp, err := c.httpClient.Do(req)
		if err != nil {
			return apperror.Internal(fmt.Errorf("github api request failed: %w", err))
		}

		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode == http.StatusServiceUnavailable {
			lastResp = resp
			resp.Body.Close()
			if attempt < maxAttempts {
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(delay):
					delay = min(delay*2, 10*time.Second)
					continue
				}
			}
		}

		lastResp = resp
		break
	}

	if lastResp == nil {
		return apperror.Internal(errors.New("github api request produced no response"))
	}
	defer lastResp.Body.Close()

	if lastResp.StatusCode >= 400 {
		respBytes, _ := io.ReadAll(lastResp.Body)
		if lastResp.StatusCode == http.StatusNotFound {
			return apperror.NotFound("github_resource", path)
		}
		if lastResp.StatusCode == http.StatusConflict && strings.Contains(string(respBytes), "Git Repository is empty") {
			return apperror.NotFound("github_resource", path)
		}
		if lastResp.StatusCode == http.StatusUnauthorized || lastResp.StatusCode == http.StatusForbidden {
			return apperror.New(apperror.CodeUnauthorized, "github authentication failed")
		}
		return apperror.Internal(fmt.Errorf("github api %s returned %d: %s", path, lastResp.StatusCode, string(respBytes)))
	}

	if out != nil {
		if err := json.NewDecoder(lastResp.Body).Decode(out); err != nil {
			return fmt.Errorf("decode github response: %w", err)
		}
	}

	return nil
}

func isNotFound(err error) bool {
	var appErr *apperror.Error
	if errors.As(err, &appErr) {
		return appErr.Code == "RESOURCE_NOT_FOUND" || strings.Contains(string(appErr.Code), "NOT_FOUND")
	}
	if err != nil && (strings.Contains(err.Error(), "Git Repository is empty") || strings.Contains(err.Error(), "409")) {
		return true
	}
	return false
}
