package cloudflare_test

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"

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

func loadDotEnvIfNeeded() {
	_, filename, _, ok := runtime.Caller(0)
	if !ok {
		return
	}
	envPath := filepath.Join(filepath.Dir(filename), "../../../.env")
	file, err := os.Open(envPath)
	if err != nil {
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) != 2 {
			continue
		}
		key := strings.TrimSpace(parts[0])
		val := strings.Trim(strings.TrimSpace(parts[1]), `"'`)
		if os.Getenv(key) == "" && val != "" {
			os.Setenv(key, val)
		}
	}
	if err := scanner.Err(); err != nil {
		fmt.Fprintf(os.Stderr, "warning: scanning .env file: %v\n", err)
	}
}

func getCloudConfig() (cloudConfig, error) {
	bridgeURL := strings.TrimSpace(os.Getenv("CF_SANDBOX_BRIDGE_URL"))
	bridgeToken := strings.TrimSpace(os.Getenv("CF_SANDBOX_BRIDGE_TOKEN"))
	appIDStr := strings.TrimSpace(os.Getenv("GITHUB_APP_ID"))
	privKey := strings.TrimSpace(os.Getenv("GITHUB_APP_PRIVATE_KEY"))
	installIDStr := strings.TrimSpace(os.Getenv("GITHUB_INSTALLATION_ID"))
	org := strings.TrimSpace(os.Getenv("GITHUB_ORGANIZATION"))
	if org == "" {
		org = "vibeeasy"
	}

	// Support path to .pem file as well as raw PEM string
	if privKey != "" && !strings.HasPrefix(privKey, "-----BEGIN") {
		resolvedPath := privKey
		if !filepath.IsAbs(resolvedPath) {
			_, callerFile, _, ok := runtime.Caller(0)
			if ok {
				resolvedPath = filepath.Join(filepath.Dir(callerFile), "../../../", privKey)
			}
		}
		if _, err := os.Stat(resolvedPath); err == nil {
			if content, err := os.ReadFile(resolvedPath); err == nil {
				privKey = strings.TrimSpace(string(content))
			}
		}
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
		return cloudConfig{}, fmt.Errorf("missing required real-cloud configuration environment variables: %s", strings.Join(missing, ", "))
	}

	appID, err := strconv.ParseInt(appIDStr, 10, 64)
	if err != nil {
		return cloudConfig{}, fmt.Errorf("invalid GITHUB_APP_ID: %v", err)
	}

	installID, err := strconv.ParseInt(installIDStr, 10, 64)
	if err != nil {
		return cloudConfig{}, fmt.Errorf("invalid GITHUB_INSTALLATION_ID: %v", err)
	}

	return cloudConfig{
		BridgeURL:            bridgeURL,
		BridgeToken:          bridgeToken,
		GitHubAppID:          appID,
		GitHubPrivateKey:     privKey,
		GitHubInstallationID: installID,
		GitHubOrg:            org,
	}, nil
}

func loadCloudConfig(t *testing.T) cloudConfig {
	t.Helper()

	loadDotEnvIfNeeded()

	if os.Getenv("VIBEEASY_CLOUD_TESTS") != "true" {
		t.Skip("real cloud tests disabled (set VIBEEASY_CLOUD_TESTS=true to enable)")
	}

	cfg, err := getCloudConfig()
	if err != nil {
		t.Fatalf("%v", err)
	}
	return cfg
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
	actor := testapp.DevAdminActor()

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

type PlaywrightSession struct {
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
}

func getHMRScriptPath() string {
	_, filename, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(filename), "hmr_browser.mjs")
}

func startPlaywrightSession(t *testing.T, targetURL string, initialMarker string, timeout time.Duration) *PlaywrightSession {
	t.Helper()
	scriptPath := getHMRScriptPath()
	cmd := exec.Command("node", scriptPath, "interactive")
	stdin, err := cmd.StdinPipe()
	if err != nil {
		t.Fatalf("stdin pipe: %v", err)
	}
	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatalf("stdout pipe: %v", err)
	}
	cmd.Stderr = os.Stderr

	if err := cmd.Start(); err != nil {
		t.Fatalf("start playwright interactive session: %v", err)
	}

	reader := bufio.NewReader(stdoutPipe)
	session := &PlaywrightSession{
		cmd:    cmd,
		stdin:  stdin,
		stdout: reader,
	}

	timeoutMs := int(timeout.Milliseconds())
	fmt.Fprintf(stdin, "OPEN %s %s %d\n", targetURL, initialMarker, timeoutMs)

	line, err := reader.ReadString('\n')
	if err != nil {
		t.Fatalf("read OPEN response: %v", err)
	}
	trimmed := strings.TrimSpace(line)
	if !strings.HasPrefix(trimmed, "READY ") {
		t.Fatalf("playwright open failed: %s", trimmed)
	}
	t.Logf("==> Playwright page ready, instance ID: %s", strings.TrimPrefix(trimmed, "READY "))
	return session
}

func (s *PlaywrightSession) WaitForHMR(t *testing.T, updatedMarker string, timeout time.Duration) {
	t.Helper()
	timeoutMs := int(timeout.Milliseconds())
	fmt.Fprintf(s.stdin, "WAIT_HMR %s %d\n", updatedMarker, timeoutMs)

	line, err := s.stdout.ReadString('\n')
	if err != nil {
		t.Fatalf("read WAIT_HMR response: %v", err)
	}
	trimmed := strings.TrimSpace(line)
	if trimmed != "HMR_SUCCESS" {
		t.Fatalf("HMR assertion failed: %s", trimmed)
	}
	t.Logf("==> Verified native browser HMR: DOM updated and page instance survived without reload")
}

func (s *PlaywrightSession) Close() {
	if s.stdin != nil {
		fmt.Fprintf(s.stdin, "CLOSE\n")
		_ = s.stdin.Close()
	}
	if s.cmd != nil && s.cmd.Process != nil {
		_ = s.cmd.Wait()
	}
}

func verifyDOMMarker(t *testing.T, targetURL string, expectedMarker string, timeout time.Duration) {
	t.Helper()
	scriptPath := getHMRScriptPath()
	timeoutMs := int(timeout.Milliseconds())
	cmd := exec.Command("node", scriptPath, "check", targetURL, expectedMarker, strconv.Itoa(timeoutMs))
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("verify DOM marker %q on %s failed: %v (output: %s)", expectedMarker, targetURL, err, string(out))
	}
	t.Logf("==> Confirmed DOM marker %q on %s", expectedMarker, targetURL)
}

func collectDiagnostics(t *testing.T, app *testapp.App, actor identity.Actor, appID string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	t.Log("===> [DIAGNOSTIC DUMP ON FAILURE]")
	insp, err := app.Sandbox.Inspect(ctx, actor, appID)
	if err == nil {
		t.Logf("DIAGNOSTIC Inspect: status=%s path=%s dev_state=%s dev_proc_id=%v dev_pid=%v",
			insp.Status, insp.Workspace.Path, insp.DevServer.State, insp.DevServer.ProcessID, insp.DevServer.PID)
	} else {
		t.Logf("DIAGNOSTIC Inspect error: %v", err)
	}

	procs, err := app.Sandbox.Processes(ctx, actor, appID)
	if err == nil {
		t.Logf("DIAGNOSTIC Processes: count=%d", len(procs))
		for _, p := range procs {
			t.Logf("  proc id=%s pid=%d status=%s cmd=%v", p.ID, p.PID, p.Status, p.Command)
		}
	} else {
		t.Logf("DIAGNOSTIC Processes error: %v", err)
	}

	statusRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "status", "--porcelain"},
	})
	if err == nil {
		t.Logf("DIAGNOSTIC git status: %s", strings.TrimSpace(statusRes.Stdout))
	} else {
		t.Logf("DIAGNOSTIC git status error: %v", err)
	}
}
