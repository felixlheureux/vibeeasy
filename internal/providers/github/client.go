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
	"log/slog"
	mrand "math/rand/v2"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/repositories"
)

// Config configures the GitHub App provider client.
type Config struct {
	AppID           int64
	PrivateKey      string
	InstallationID  int64
	Token           string // personal access token fallback for local dev
	Organization    string
	StarterTemplate string // e.g. "vibeeasy/starter"
	BaseURL         string
	HTTPClient      *http.Client
}

// Client implements repositories.GitProvider for GitHub.
type Client struct {
	cfg             Config
	baseURL         string
	httpClient      *http.Client
	org             string
	starterTemplate string

	tokenMu    sync.Mutex
	tokenCache map[string]cachedToken

	templateMu        sync.RWMutex
	templateValidated bool

	// Rate limiting:
	// Local mutation mutex enforces >= 1.0s spacing for single-process operation and test suites.
	// In multi-replica production (e.g. multiple Cloud Run instances), repository provisioning
	// is globally rate-limited via a Cloud Tasks queue.
	mutationMu   sync.Mutex
	lastMutation time.Time
	readSem      chan struct{}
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
	starterTemplate := cfg.StarterTemplate
	if starterTemplate == "" {
		starterTemplate = "vibeeasy/starter"
	}

	return &Client{
		cfg:             cfg,
		baseURL:         baseURL,
		httpClient:      client,
		org:             org,
		starterTemplate: starterTemplate,
		tokenCache:      make(map[string]cachedToken),
		readSem:         make(chan struct{}, 10), // max 10 concurrent in-flight GETs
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

type ghTemplateRepoResp struct {
	FullName   string `json:"full_name"`
	IsTemplate bool   `json:"is_template"`
	Private    bool   `json:"private"`
}

func (c *Client) validateTemplatePrerequisite(ctx context.Context) error {
	c.templateMu.RLock()
	if c.templateValidated {
		c.templateMu.RUnlock()
		return nil
	}
	c.templateMu.RUnlock()

	c.templateMu.Lock()
	defer c.templateMu.Unlock()
	if c.templateValidated {
		return nil
	}

	templatePath := fmt.Sprintf("/repos/%s", c.starterTemplate)
	var repo ghTemplateRepoResp
	err := c.do(ctx, http.MethodGet, templatePath, nil, &repo)
	if err != nil {
		return apperror.Configuration(fmt.Sprintf("starter template repository %q does not exist or is inaccessible: %v", c.starterTemplate, err)).WithCause(err)
	}

	if !repo.IsTemplate {
		return apperror.Configuration(fmt.Sprintf("starter template repository %q has is_template=false; please enable template repository setting on GitHub", c.starterTemplate))
	}

	c.templateValidated = true
	return nil
}

type generateRepoReq struct {
	Owner              string `json:"owner"`
	Name               string `json:"name"`
	Description        string `json:"description"`
	Private            bool   `json:"private"`
	IncludeAllBranches bool   `json:"include_all_branches"`
}

// EnsureRepository provisions or verifies a deterministic private managed repository for an app,
// generating it from the starter template repository and initializing vibeeasy/dev.
func (c *Client) EnsureRepository(ctx context.Context, appID uuid.UUID, appName string) (*repositories.ProviderRepository, error) {
	repoName := fmt.Sprintf("app-%s", appID.String())
	repoFullName := fmt.Sprintf("%s/%s", c.org, repoName)

	// 1. Check if repository already exists
	var existing ghRepoResp
	err := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s", repoFullName), nil, &existing)
	if err == nil {
		// Existing repo: check if vibeeasy/dev branch already exists.
		// If vibeeasy/dev already exists, NEVER reset it to main: active development intentionally diverges.
		var devRef ghRefResp
		devErr := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", existing.FullName, repositories.DevelopmentBranch), nil, &devRef)
		if devErr == nil && devRef.Object.SHA != "" {
			return &repositories.ProviderRepository{
				ID:            existing.FullName,
				CloneURL:      existing.CloneURL,
				DefaultBranch: repositories.DefaultBranch,
			}, nil
		}

		// Partial provisioning repair: repository exists, but vibeeasy/dev does not exist.
		// Repair by fetching current main SHA and creating vibeeasy/dev.
		var mainRef ghRefResp
		mainErr := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", existing.FullName, repositories.DefaultBranch), nil, &mainRef)
		if mainErr != nil {
			return nil, fmt.Errorf("read main branch to repair missing %s: %w", repositories.DevelopmentBranch, mainErr)
		}

		createDevReq := map[string]any{
			"ref": fmt.Sprintf("refs/heads/%s", repositories.DevelopmentBranch),
			"sha": mainRef.Object.SHA,
		}
		var createdDevRef ghRefResp
		if err := c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/refs", existing.FullName), createDevReq, &createdDevRef); err != nil {
			return nil, fmt.Errorf("repair %s branch: %w", repositories.DevelopmentBranch, err)
		}

		return &repositories.ProviderRepository{
			ID:            existing.FullName,
			CloneURL:      existing.CloneURL,
			DefaultBranch: repositories.DefaultBranch,
		}, nil
	}

	if !isNotFound(err) {
		return nil, fmt.Errorf("check github repository %s: %w", repoFullName, err)
	}

	// 2. Validate template prerequisite (cached per client instance)
	if err := c.validateTemplatePrerequisite(ctx); err != nil {
		return nil, err
	}

	// 3. Generate repository from template in one single provisioning mutation
	genReq := generateRepoReq{
		Owner:              c.org,
		Name:               repoName,
		Description:        fmt.Sprintf("VibeEasy source storage for %s", appName),
		Private:            true,
		IncludeAllBranches: false,
	}
	var created ghRepoResp
	genPath := fmt.Sprintf("/repos/%s/generate", c.starterTemplate)
	if err := c.do(ctx, http.MethodPost, genPath, genReq, &created); err != nil {
		return nil, fmt.Errorf("generate repository from template %s: %w", c.starterTemplate, err)
	}
	repoFullName = created.FullName

	// 4. Read main ref with short bounded readiness retry (handling GitHub post-generation replication)
	mainSHA, err := c.waitForMainRef(ctx, repoFullName)
	if err != nil {
		return nil, fmt.Errorf("resolve main branch on generated repository %s: %w", repoFullName, err)
	}

	// 5. Create vibeeasy/dev pointing to main SHA
	createDevReq := map[string]any{
		"ref": fmt.Sprintf("refs/heads/%s", repositories.DevelopmentBranch),
		"sha": mainSHA,
	}
	var createdDevRef ghRefResp
	if err := c.do(ctx, http.MethodPost, fmt.Sprintf("/repos/%s/git/refs", repoFullName), createDevReq, &createdDevRef); err != nil {
		return nil, fmt.Errorf("create %s branch on %s: %w", repositories.DevelopmentBranch, repoFullName, err)
	}

	// 6. Verify vibeeasy/dev ref resolved and matches main SHA
	var verifyDevRef ghRefResp
	if err := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DevelopmentBranch), nil, &verifyDevRef); err != nil {
		return nil, fmt.Errorf("verify %s branch on %s: %w", repositories.DevelopmentBranch, repoFullName, err)
	}
	if verifyDevRef.Object.SHA != mainSHA {
		return nil, fmt.Errorf("verified %s branch SHA mismatch: got %s, expected %s", repositories.DevelopmentBranch, verifyDevRef.Object.SHA, mainSHA)
	}

	return &repositories.ProviderRepository{
		ID:            repoFullName,
		CloneURL:      fmt.Sprintf("https://github.com/%s.git", repoFullName),
		DefaultBranch: repositories.DefaultBranch,
	}, nil
}

func (c *Client) waitForMainRef(ctx context.Context, repoFullName string) (string, error) {
	backoffs := []time.Duration{
		250 * time.Millisecond,
		500 * time.Millisecond,
		1000 * time.Millisecond,
		2000 * time.Millisecond,
	}

	for attempt := 0; attempt <= len(backoffs); attempt++ {
		var mainRef ghRefResp
		err := c.do(ctx, http.MethodGet, fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoFullName, repositories.DefaultBranch), nil, &mainRef)
		if err == nil && mainRef.Object.SHA != "" {
			return mainRef.Object.SHA, nil
		}

		if attempt < len(backoffs) {
			wait := backoffs[attempt]
			select {
			case <-ctx.Done():
				return "", ctx.Err()
			case <-time.After(wait):
			}
		}
	}
	return "", fmt.Errorf("main branch ref did not become ready on %s after retries", repoFullName)
}

// ResetBranch forcefully updates a branch ref to a target commit SHA.
func (c *Client) ResetBranch(ctx context.Context, repoID, branch, targetSHA string) error {
	reqBody := map[string]any{
		"sha":   targetSHA,
		"force": true,
	}
	var res ghRefResp
	path := fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoID, branch)
	return c.do(ctx, http.MethodPatch, path, reqBody, &res)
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

func (c *Client) beforeRequest(ctx context.Context, method string) (func(), error) {
	switch method {
	case http.MethodPost, http.MethodPatch, http.MethodPut, http.MethodDelete:
		c.mutationMu.Lock()
		defer c.mutationMu.Unlock()

		wait := time.Second - time.Since(c.lastMutation)
		if wait > 0 {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(wait):
			}
		}
		c.lastMutation = time.Now()
		return func() {}, nil

	case http.MethodGet, http.MethodHead:
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case c.readSem <- struct{}{}:
			return func() { <-c.readSem }, nil
		}

	default:
		return func() {}, nil
	}
}

func sanitizeEndpointPath(path string) string {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	for i, part := range parts {
		if strings.HasPrefix(part, "app-") || len(part) == 36 || len(part) == 40 {
			parts[i] = "{id}"
		}
	}
	return "/" + strings.Join(parts, "/")
}

func (c *Client) do(ctx context.Context, method, path string, body any, out any) error {
	cleanup, err := c.beforeRequest(ctx, method)
	if err != nil {
		return err
	}
	defer cleanup()

	var bodyData []byte
	if body != nil {
		var err error
		bodyData, err = json.Marshal(body)
		if err != nil {
			return err
		}
	}

	maxAttempts := 5
	backoff := 1500 * time.Millisecond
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

		isThrottled := resp.StatusCode == http.StatusTooManyRequests
		var bodyBytes []byte
		if resp.StatusCode == http.StatusForbidden {
			rateRemaining := resp.Header.Get("X-RateLimit-Remaining")
			bodyBytes, _ = io.ReadAll(resp.Body)
			resp.Body.Close()
			msg := strings.ToLower(string(bodyBytes))
			if strings.Contains(msg, "rate limit") || strings.Contains(msg, "secondary") || rateRemaining == "0" {
				isThrottled = true
			}
			resp.Body = io.NopCloser(bytes.NewReader(bodyBytes))
		}

		if isThrottled || resp.StatusCode == http.StatusServiceUnavailable {
			lastResp = resp
			retryAfterHeader := resp.Header.Get("Retry-After")
			rateRemaining := resp.Header.Get("X-RateLimit-Remaining")
			rateResetHeader := resp.Header.Get("X-RateLimit-Reset")

			var waitDuration time.Duration
			if retryAfterHeader != "" {
				if seconds, parseErr := strconv.Atoi(retryAfterHeader); parseErr == nil && seconds > 0 {
					waitDuration = time.Duration(seconds) * time.Second
				}
			} else if rateRemaining == "0" && rateResetHeader != "" {
				if resetUnix, parseErr := strconv.ParseInt(rateResetHeader, 10, 64); parseErr == nil {
					resetTime := time.Unix(resetUnix, 0)
					if sleepSec := time.Until(resetTime); sleepSec > 0 {
						waitDuration = sleepSec
					}
				}
			} else {
				// Secondary abuse limit without header: wait minimum 60s base with jitter
				jitter := time.Duration(mrand.IntN(5000)) * time.Millisecond
				waitDuration = max(60*time.Second, backoff) + jitter
				backoff = backoff * 2
			}

			endpointFamily := sanitizeEndpointPath(path)
			slog.Warn("github rate limit reached, backing off",
				"github.status", resp.StatusCode,
				"github.request_method", method,
				"github.endpoint_family", endpointFamily,
				"github.retry_after", retryAfterHeader,
				"github.rate_remaining", rateRemaining,
				"github.rate_reset", rateResetHeader,
				"github.retry_attempt", attempt,
				"github.wait_duration", waitDuration.String(),
			)

			resp.Body.Close()

			if attempt < maxAttempts {
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(waitDuration):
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
