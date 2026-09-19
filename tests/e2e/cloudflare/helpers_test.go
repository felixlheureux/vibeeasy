package cloudflare_test

import (
	"context"
	"io"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/platform/identity"
	"github.com/vibeeasy/platform/internal/providers/github"
	"github.com/vibeeasy/platform/internal/sandbox"
	"github.com/vibeeasy/platform/internal/testapp"
)

type cloudConfig struct {
	BridgeURL            string
	BridgeToken          string
	GitHubAppID          int64
	GitHubPrivateKey     string
	GitHubInstallationID int64
	GitHubOrg            string
}

func loadCloudConfig(t *testing.T) cloudConfig {
	t.Helper()

	if os.Getenv("VIBEEASY_CLOUD_TESTS") != "true" {
		t.Skip("real cloud tests disabled (set VIBEEASY_CLOUD_TESTS=true to enable)")
	}

	bridgeURL := strings.TrimSpace(os.Getenv("CF_SANDBOX_BRIDGE_URL"))
	bridgeToken := strings.TrimSpace(os.Getenv("CF_SANDBOX_BRIDGE_TOKEN"))
	appIDStr := strings.TrimSpace(os.Getenv("GITHUB_APP_ID"))
	privKey := strings.TrimSpace(os.Getenv("GITHUB_APP_PRIVATE_KEY"))
	installIDStr := strings.TrimSpace(os.Getenv("GITHUB_INSTALLATION_ID"))
	org := strings.TrimSpace(os.Getenv("GITHUB_ORGANIZATION"))
	if org == "" {
		org = "vibeeasy"
	}

	var missing []string
	if bridgeURL == "" {
		missing = append(missing, "CF_SANDBOX_BRIDGE_URL")
	}
	if bridgeToken == "" {
		missing = append(missing, "CF_SANDBOX_BRIDGE_TOKEN")
	}
	if appIDStr == "" {
		missing = append(missing, "GITHUB_APP_ID")
	}
	if privKey == "" {
		missing = append(missing, "GITHUB_APP_PRIVATE_KEY")
	}
	if installIDStr == "" {
		missing = append(missing, "GITHUB_INSTALLATION_ID")
	}

	if len(missing) > 0 {
		t.Fatalf("missing required real-cloud configuration environment variables: %s", strings.Join(missing, ", "))
	}

	appID, err := strconv.ParseInt(appIDStr, 10, 64)
	if err != nil {
		t.Fatalf("invalid GITHUB_APP_ID: %v", err)
	}

	installID, err := strconv.ParseInt(installIDStr, 10, 64)
	if err != nil {
		t.Fatalf("invalid GITHUB_INSTALLATION_ID: %v", err)
	}

	return cloudConfig{
		BridgeURL:            bridgeURL,
		BridgeToken:          bridgeToken,
		GitHubAppID:          appID,
		GitHubPrivateKey:     privKey,
		GitHubInstallationID: installID,
		GitHubOrg:            org,
	}
}

func createE2EApp(t *testing.T, ctx context.Context, cfg cloudConfig) (*testapp.App, *github.Client, *sandbox.BridgeClient, identity.Actor) {
	t.Helper()

	if sharedHarness == nil {
		t.Fatal("shared PostgreSQL harness is not initialized")
	}

	ghClient := github.NewClient(github.Config{
		AppID:          cfg.GitHubAppID,
		PrivateKey:     cfg.GitHubPrivateKey,
		InstallationID: cfg.GitHubInstallationID,
		Organization:   cfg.GitHubOrg,
	})

	sbClient := sandbox.NewBridgeClient(cfg.BridgeURL, cfg.BridgeToken)

	app, err := testapp.NewApp(
		ctx,
		sharedHarness,
		testapp.WithGitProvider(ghClient),
		testapp.WithSandboxRuntime(sbClient),
	)
	if err != nil {
		t.Fatalf("create test application: %v", err)
	}
	t.Cleanup(func() {
		app.Drain()
	})

	// Use the seeded development workspace and user
	actor := identity.Actor{
		ID:          id.Format(id.PrefixUser, uuid.MustParse("018f0000-0000-7000-8000-000000000002")),
		WorkspaceID: id.Format(id.PrefixWorkspace, uuid.MustParse("018f0000-0000-7000-8000-000000000001")),
		Role:        "owner",
		Type:        identity.ActorTypeHuman,
	}

	return app, ghClient, sbClient, actor
}

func eventually(t *testing.T, timeout, interval time.Duration, condition func() (bool, error)) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	var lastErr error

	for time.Now().Before(deadline) {
		ok, err := condition()
		if err != nil {
			lastErr = err
		}
		if ok {
			return
		}
		time.Sleep(interval)
	}

	if lastErr != nil {
		t.Fatalf("eventually timed out after %s (last error: %v)", timeout, lastErr)
	}
	t.Fatalf("eventually timed out after %s without condition being met", timeout)
}

func waitForSandboxBody(t *testing.T, targetURL string, expectedSubstr string, timeout time.Duration) string {
	t.Helper()
	client := &http.Client{Timeout: 5 * time.Second}
	deadline := time.Now().Add(timeout)
	var lastBody string
	var lastStatus int

	for time.Now().Before(deadline) {
		req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, targetURL, nil)
		if err == nil {
			resp, err := client.Do(req)
			if err == nil {
				lastStatus = resp.StatusCode
				bodyBytes, _ := io.ReadAll(resp.Body)
				_ = resp.Body.Close()
				lastBody = string(bodyBytes)

				if resp.StatusCode >= 200 && resp.StatusCode < 300 && strings.Contains(lastBody, expectedSubstr) {
					return lastBody
				}
			}
		}
		time.Sleep(500 * time.Millisecond)
	}

	t.Fatalf("timed out waiting for sandbox body containing %q from %s (last status: %d, last body: %s)",
		expectedSubstr, targetURL, lastStatus, lastBody)
	return ""
}

var gitSHARegex = regexp.MustCompile(`^[0-9a-f]{40}$`)

func assertValidGitSHA(t *testing.T, sha string) {
	t.Helper()
	trimmed := strings.TrimSpace(sha)
	if !gitSHARegex.MatchString(trimmed) {
		t.Fatalf("expected valid 40-character hex Git SHA, got %q", sha)
	}
	if trimmed == "0000000000000000000000000000000000000000" {
		t.Fatal("SHA cannot be all zeros")
	}
	if trimmed == "c0ffee1" || trimmed == "abcdef123456" {
		t.Fatalf("SHA cannot be a mock fixture: %s", sha)
	}
}
