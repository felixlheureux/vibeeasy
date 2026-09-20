package github_test

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/providers/github"
)

func generateTestRSAKey(t *testing.T) (*rsa.PrivateKey, string) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate rsa key: %v", err)
	}
	keyBytes := x509.MarshalPKCS1PrivateKey(key)
	pemBlock := &pem.Block{
		Type:  "RSA PRIVATE KEY",
		Bytes: keyBytes,
	}
	pemStr := string(pem.EncodeToMemory(pemBlock))
	return key, pemStr
}

func TestSignGitHubAppJWT_ClaimsAndVerification(t *testing.T) {
	privKey, pemStr := generateTestRSAKey(t)
	appID := int64(123456)
	fixedNow := time.Date(2026, 9, 19, 12, 0, 0, 0, time.UTC)

	jwtStr, err := github.SignGitHubAppJWT(appID, pemStr, fixedNow)
	if err != nil {
		t.Fatalf("sign jwt failed: %v", err)
	}

	parts := strings.Split(jwtStr, ".")
	if len(parts) != 3 {
		t.Fatalf("expected 3 parts in jwt, got %d", len(parts))
	}

	// 1. Verify Header
	headerBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		t.Fatalf("decode header: %v", err)
	}
	var header map[string]string
	if err := json.Unmarshal(headerBytes, &header); err != nil {
		t.Fatalf("unmarshal header: %v", err)
	}
	if header["alg"] != "RS256" || header["typ"] != "JWT" {
		t.Fatalf("unexpected header: %+v", header)
	}

	// 2. Verify Claims
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		t.Fatalf("decode payload: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal(payloadBytes, &payload); err != nil {
		t.Fatalf("unmarshal payload: %v", err)
	}

	expectedISS := fmt.Sprintf("%d", appID)
	if payload["iss"] != expectedISS {
		t.Fatalf("expected iss %s, got %v", expectedISS, payload["iss"])
	}

	// iat must be fixedNow - 60s
	expectedIAT := float64(fixedNow.Add(-60 * time.Second).Unix())
	if payload["iat"] != expectedIAT {
		t.Fatalf("expected iat %v, got %v", expectedIAT, payload["iat"])
	}

	// exp must be fixedNow + 10m
	expectedEXP := float64(fixedNow.Add(10 * time.Minute).Unix())
	if payload["exp"] != expectedEXP {
		t.Fatalf("expected exp %v, got %v", expectedEXP, payload["exp"])
	}

	// 3. Cryptographically verify signature with public key
	signedContent := parts[0] + "." + parts[1]
	hasher := sha256.New()
	hasher.Write([]byte(signedContent))
	hashed := hasher.Sum(nil)

	sigBytes, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		t.Fatalf("decode signature: %v", err)
	}

	if err := rsa.VerifyPKCS1v15(&privKey.PublicKey, crypto.SHA256, hashed, sigBytes); err != nil {
		t.Fatalf("rsa signature verification failed: %v", err)
	}
}

func TestClient_GetInstallationTokenCaching(t *testing.T) {
	_, pemStr := generateTestRSAKey(t)
	appID := int64(123456)
	installationID := int64(789)

	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == fmt.Sprintf("/app/installations/%d/access_tokens", installationID) {
			calls++
			w.Header().Set("Content-Type", "application/json")
			// Token valid for 1 hour
			expires := time.Now().Add(1 * time.Hour).Format(time.RFC3339)
			_, _ = w.Write([]byte(fmt.Sprintf(`{"token":"ghs_test_%d","expires_at":"%s"}`, calls, expires)))
			return
		}
		http.NotFound(w, r)
	}))
	defer server.Close()

	client := github.NewClient(github.Config{
		AppID:          appID,
		PrivateKey:     pemStr,
		InstallationID: installationID,
		BaseURL:        server.URL,
	})

	ctx := context.Background()

	// First call -> exchanges token
	tok1, err := client.GetInstallationToken(ctx, "vibeeasy/app-1")
	if err != nil {
		t.Fatalf("first token call failed: %v", err)
	}
	if tok1 != "ghs_test_1" {
		t.Fatalf("expected ghs_test_1, got %s", tok1)
	}
	if calls != 1 {
		t.Fatalf("expected 1 call, got %d", calls)
	}

	// Second call -> returns cached token, no new request
	tok2, err := client.GetInstallationToken(ctx, "vibeeasy/app-1")
	if err != nil {
		t.Fatalf("second token call failed: %v", err)
	}
	if tok2 != tok1 {
		t.Fatalf("expected cached token %s, got %s", tok1, tok2)
	}
	if calls != 1 {
		t.Fatalf("expected still 1 call due to cache, got %d", calls)
	}
}

func TestClient_EnsureRepository_FullLifecycle(t *testing.T) {
	appID := uuid.New()
	appName := "test-app"
	expectedRepo := fmt.Sprintf("vibeeasy/app-%s", appID.String())

	var templateChecked bool
	var templateGenerated bool
	var devCreated bool

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		switch {
		// Template validation
		case r.Method == http.MethodGet && r.URL.Path == "/repos/vibeeasy/starter":
			templateChecked = true
			_, _ = w.Write([]byte(`{"full_name":"vibeeasy/starter","is_template":true}`))

		// 1. Check repo exists -> 404 initially
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo:
			if !templateGenerated {
				http.Error(w, `{"message":"Not Found"}`, http.StatusNotFound)
				return
			}
			_, _ = w.Write([]byte(fmt.Sprintf(`{"id":1,"full_name":"%s","clone_url":"https://github.com/%s.git"}`, expectedRepo, expectedRepo)))

		// 2. Generate repo from template
		case r.Method == http.MethodPost && r.URL.Path == "/repos/vibeeasy/starter/generate":
			templateGenerated = true
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(fmt.Sprintf(`{"id":1,"full_name":"%s","clone_url":"https://github.com/%s.git"}`, expectedRepo, expectedRepo)))

		// 3. Get main branch ref
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo+"/git/refs/heads/main":
			if !templateGenerated {
				http.Error(w, `{"message":"Not Found"}`, http.StatusNotFound)
				return
			}
			_, _ = w.Write([]byte(`{"ref":"refs/heads/main","object":{"sha":"commit_starter_sha"}}`))

		// 4. Create vibeeasy/dev ref
		case r.Method == http.MethodPost && r.URL.Path == "/repos/"+expectedRepo+"/git/refs":
			devCreated = true
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"ref":"refs/heads/vibeeasy/dev","object":{"sha":"commit_starter_sha"}}`))

		// 5. Verify dev ref
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo+"/git/refs/heads/vibeeasy/dev":
			if !devCreated {
				http.Error(w, `{"message":"Not Found"}`, http.StatusNotFound)
				return
			}
			_, _ = w.Write([]byte(`{"ref":"refs/heads/vibeeasy/dev","object":{"sha":"commit_starter_sha"}}`))

		// 6. Delete repo
		case r.Method == http.MethodDelete && r.URL.Path == "/repos/"+expectedRepo:
			w.WriteHeader(http.StatusNoContent)

		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := github.NewClient(github.Config{
		Token:   "pat_test_token",
		BaseURL: server.URL,
	})

	ctx := context.Background()
	repo, err := client.EnsureRepository(ctx, appID, appName)
	if err != nil {
		t.Fatalf("EnsureRepository failed: %v", err)
	}

	if repo.ID != expectedRepo {
		t.Fatalf("expected repo ID %s, got %s", expectedRepo, repo.ID)
	}
	if !templateChecked {
		t.Fatal("expected starter template validated")
	}
	if !templateGenerated {
		t.Fatal("expected repo generated from starter template")
	}
	if !devCreated {
		t.Fatal("expected vibeeasy/dev branch created from starter commit")
	}

	// Verify DeleteRepository
	if err := client.DeleteRepository(ctx, repo.ID); err != nil {
		t.Fatalf("DeleteRepository failed: %v", err)
	}
}

func TestClient_EnsureRepository_PartialRetry_NoDuplicateBootstrap(t *testing.T) {
	appID := uuid.New()
	appName := "retry-app"
	expectedRepo := fmt.Sprintf("vibeeasy/app-%s", appID.String())

	var devBranchCreated bool
	var newCommitsCount int

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		switch {
		// Repo exists
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo:
			_, _ = w.Write([]byte(fmt.Sprintf(`{"id":42,"full_name":"%s","clone_url":"https://github.com/%s.git"}`, expectedRepo, expectedRepo)))

		// Main branch already exists and points to starter commit
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo+"/git/refs/heads/main":
			_, _ = w.Write([]byte(`{"ref":"refs/heads/main","object":{"sha":"commit_starter_existing"}}`))

		// Commit details report Bootstrap commit already exists
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo+"/git/commits/commit_starter_existing":
			_, _ = w.Write([]byte(`{
				"sha":"commit_starter_existing",
				"commit":{"message":"Bootstrap VibeEasy starter application"},
				"tree":{"sha":"existing_tree_sha"}
			}`))

		// dev branch check: initially 404, then 200
		case r.Method == http.MethodGet && r.URL.Path == "/repos/"+expectedRepo+"/git/refs/heads/vibeeasy/dev":
			if !devBranchCreated {
				http.Error(w, `{"message":"Not Found"}`, http.StatusNotFound)
				return
			}
			_, _ = w.Write([]byte(`{"ref":"refs/heads/vibeeasy/dev","object":{"sha":"commit_starter_existing"}}`))

		// Create dev branch ref
		case r.Method == http.MethodPost && r.URL.Path == "/repos/"+expectedRepo+"/git/refs":
			devBranchCreated = true
			_, _ = w.Write([]byte(`{"ref":"refs/heads/vibeeasy/dev","object":{"sha":"commit_starter_existing"}}`))

		// If any commit creation occurs, count it (must remain 0)
		case r.Method == http.MethodPost && r.URL.Path == "/repos/"+expectedRepo+"/git/commits":
			newCommitsCount++
			_, _ = w.Write([]byte(`{"sha":"new_commit"}`))

		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := github.NewClient(github.Config{
		Token:   "pat_test_token",
		BaseURL: server.URL,
	})

	ctx := context.Background()

	// First ensure: creates missing vibeeasy/dev ref without re-creating commits
	repo1, err := client.EnsureRepository(ctx, appID, appName)
	if err != nil {
		t.Fatalf("first EnsureRepository failed: %v", err)
	}

	// Second ensure: fully idempotent, returns existing repo
	repo2, err := client.EnsureRepository(ctx, appID, appName)
	if err != nil {
		t.Fatalf("second EnsureRepository failed: %v", err)
	}

	if repo1.ID != expectedRepo || repo2.ID != expectedRepo {
		t.Fatalf("unexpected repo ID: %s, %s", repo1.ID, repo2.ID)
	}
	if newCommitsCount != 0 {
		t.Fatalf("DUPLICATE COMMITS DETECTED: expected 0 new commits on retry, got %d", newCommitsCount)
	}
}

func TestClient_EnsureRepository_TemplateNotConfigured(t *testing.T) {
	appID := uuid.New()
	appName := "invalid-template-app"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodGet && r.URL.Path == "/repos/vibeeasy/starter" {
			_, _ = w.Write([]byte(`{"full_name":"vibeeasy/starter","is_template":false}`))
			return
		}
		http.NotFound(w, r)
	}))
	defer server.Close()

	client := github.NewClient(github.Config{
		Token:   "pat_test_token",
		BaseURL: server.URL,
	})

	ctx := context.Background()
	_, err := client.EnsureRepository(ctx, appID, appName)
	if err == nil {
		t.Fatal("expected EnsureRepository to fail when is_template is false")
	}
	if !strings.Contains(err.Error(), "is_template=false") {
		t.Fatalf("expected error to mention is_template=false, got: %v", err)
	}
}

func TestClient_ResetBranch(t *testing.T) {
	repoID := "vibeeasy/app-fixture"
	branch := "vibeeasy/dev"
	targetSHA := "baseline_commit_sha_12345"

	var patchReceived bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodPatch && r.URL.Path == fmt.Sprintf("/repos/%s/git/refs/heads/%s", repoID, branch) {
			patchReceived = true
			var body map[string]any
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Fatalf("decode patch body: %v", err)
			}
			if body["sha"] != targetSHA {
				t.Fatalf("expected sha %s, got %v", targetSHA, body["sha"])
			}
			if body["force"] != true {
				t.Fatalf("expected force=true, got %v", body["force"])
			}
			_, _ = w.Write([]byte(fmt.Sprintf(`{"ref":"refs/heads/%s","object":{"sha":"%s"}}`, branch, targetSHA)))
			return
		}
		http.NotFound(w, r)
	}))
	defer server.Close()

	client := github.NewClient(github.Config{
		Token:   "pat_test_token",
		BaseURL: server.URL,
	})

	ctx := context.Background()
	err := client.ResetBranch(ctx, repoID, branch, targetSHA)
	if err != nil {
		t.Fatalf("ResetBranch failed: %v", err)
	}
	if !patchReceived {
		t.Fatal("expected PATCH request to reset branch")
	}
}

func TestClient_RateLimiter_RetryAfter(t *testing.T) {
	attempts := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		attempts++
		if attempts == 1 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"message":"You have exceeded a secondary rate limit."}`))
			return
		}
		_, _ = w.Write([]byte(`{"full_name":"vibeeasy/starter","is_template":true}`))
	}))
	defer server.Close()

	client := github.NewClient(github.Config{
		Token:   "pat_test_token",
		BaseURL: server.URL,
	})

	ctx := context.Background()
	start := time.Now()
	_, err := client.EnsureRepository(ctx, uuid.New(), "retry-app")
	// Will fail on generate since server doesn't mock everything, but must have retried after >= 1s
	elapsed := time.Since(start)
	if attempts < 2 {
		t.Fatalf("expected at least 2 attempts after 429, got %d (err: %v)", attempts, err)
	}
	if elapsed < 1*time.Second {
		t.Fatalf("expected elapsed time >= 1s, got %v", elapsed)
	}
}

