package cloudflare_test

import (
	"context"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/apps"
	"github.com/vibeeasy/platform/internal/sandbox"
)

// TestE2E_SandboxDevelopmentLoop is the primary golden path test proving the complete
// VibeEasy Sandbox development loop against real Cloudflare Sandbox and private GitHub infrastructure.
func TestE2E_SandboxDevelopmentLoop(t *testing.T) {
	cfg := loadCloudConfig(t)
	ctx := context.Background()

	app, ghClient, _, actor := createE2EApp(t, ctx, cfg)

	appName := fmt.Sprintf("ve-e2e-%d-%s", time.Now().Unix(), uuid.New().String()[:6])

	// Phase 1: Real apps.create initiates private managed repository provisioning
	t.Logf("==> [Phase 1] Calling apps.create for %s", appName)
	createdApp, _, err := app.Apps.Create(ctx, actor, apps.CreateAppCommand{
		Name: appName,
	})
	if err != nil {
		t.Fatalf("apps.create failed: %v", err)
	}
	appID := createdApp.ID.String()
	t.Logf("==> Created app %s (id: %s)", appName, appID)

	// Register automated cleanup immediately
	t.Cleanup(func() {
		if t.Failed() {
			collectDiagnostics(t, app, actor, appID)
		}

		t.Logf("==> Cleaning up test resources for app %s", appID)
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()

		_ = app.Sandbox.DestroySandbox(cleanupCtx, actor, appID)

		repoFullName := fmt.Sprintf("%s/app-%s", cfg.GitHubOrg, appID)
		if err := ghClient.DeleteRepository(cleanupCtx, repoFullName); err != nil {
			t.Logf("CLEANUP FAILURE: failed to delete GitHub repository %s: %v. Please remove manually.", repoFullName, err)
		} else {
			t.Logf("==> Successfully deleted GitHub repository %s", repoFullName)
		}
	})

	// Phase 2: Start Real Sandbox via Ensure
	t.Logf("==> [Phase 2] Calling Ensure(app_id)")
	info, err := app.Sandbox.Ensure(ctx, actor, appID)
	if err != nil {
		t.Fatalf("Ensure failed: %v", err)
	}
	if info.Status != "ready" {
		t.Fatalf("expected status 'ready', got '%s'", info.Status)
	}
	if info.URL == "" {
		t.Fatal("expected non-empty sandbox URL from Ensure")
	}
	if info.Timings != nil {
		t.Logf("==> [Phase 2 Timings] total: %dms (git_hydrate: %dms, pnpm_install: %dms, dev_server_ready: %dms)",
			info.Timings.EnsureTotalMs,
			info.Timings.GitHydrateMs,
			info.Timings.DependencyInstallMs,
			info.Timings.DevServerReadyMs,
		)
	}
	t.Logf("==> Sandbox ready at URL: %s", info.URL)

	// Phase 3: Verify Hydration inside physical Sandbox
	t.Logf("==> [Phase 3] Verifying hydration inside physical Sandbox compute")
	branchRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "branch", "--show-current"},
	})
	if err != nil {
		t.Fatalf("exec git branch failed: %v", err)
	}
	if strings.TrimSpace(branchRes.Stdout) != "vibeeasy/dev" {
		t.Fatalf("expected current branch 'vibeeasy/dev', got '%s'", strings.TrimSpace(branchRes.Stdout))
	}

	shaRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "rev-parse", "HEAD"},
	})
	if err != nil {
		t.Fatalf("exec git rev-parse failed: %v", err)
	}
	bootstrapSHA := strings.TrimSpace(shaRes.Stdout)
	assertValidGitSHA(t, bootstrapSHA)
	t.Logf("==> Hydrated workspace HEAD SHA: %s", bootstrapSHA)

	pkgRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"test", "-f", "/workspace/app/package.json"},
	})
	if err != nil || pkgRes.ExitCode != 0 {
		t.Fatalf("package.json does not exist in /workspace/app: %+v", pkgRes)
	}

	lockRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"test", "-f", "/workspace/app/pnpm-lock.yaml"},
	})
	if err != nil || lockRes.ExitCode != 0 {
		t.Fatalf("pnpm-lock.yaml does not exist in /workspace/app: %+v", lockRes)
	}

	// Phase 4: Verify Dev Process
	t.Logf("==> [Phase 4] Verifying running development server process")
	procs, err := app.Sandbox.Processes(ctx, actor, appID)
	if err != nil {
		t.Fatalf("inspect processes failed: %v", err)
	}
	if len(procs) == 0 {
		t.Fatal("expected at least one running process in sandbox")
	}

	var devProc *sandbox.ProcessInfo
	expectedArgv := []string{"pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"}
	for i := range procs {
		p := &procs[i]
		if p.Status == "running" && len(p.Command) == len(expectedArgv) {
			match := true
			for j := range expectedArgv {
				if p.Command[j] != expectedArgv[j] {
					match = false
					break
				}
			}
			if match {
				devProc = p
				break
			}
		}
	}
	if devProc == nil {
		t.Fatalf("no running dev server matching argv %v found in %+v", expectedArgv, procs)
	}
	initialProcessHandle := devProc.ID
	initialProcessPID := devProc.PID
	t.Logf("==> Discovered running dev server Cloudflare process handle: %s (PID: %d)", initialProcessHandle, initialProcessPID)

	// Phase 5: Verify Initial Application HTTP response via Playwright
	t.Logf("==> [Phase 5] Opening Playwright browser session for initial marker VIBEEASY_E2E_INITIAL")
	browserSession := startPlaywrightSession(t, info.URL, "VIBEEASY_E2E_INITIAL", 45*time.Second)
	defer browserSession.Close()

	// Phase 6: Modify Application Source
	t.Logf("==> [Phase 6] Modifying application via workspace.write")
	existingContent, err := app.Sandbox.ReadFile(ctx, actor, appID, "src/App.tsx")
	if err != nil {
		t.Fatalf("read src/App.tsx failed: %v", err)
	}
	if !strings.Contains(string(existingContent), "VIBEEASY_E2E_INITIAL") {
		t.Fatalf("expected src/App.tsx to contain VIBEEASY_E2E_INITIAL, got: %s", string(existingContent))
	}

	updatedContent := strings.Replace(string(existingContent), "VIBEEASY_E2E_INITIAL", "VIBEEASY_E2E_UPDATED", 1)
	err = app.Sandbox.WriteFile(ctx, actor, appID, "src/App.tsx", []byte(updatedContent))
	if err != nil {
		t.Fatalf("write src/App.tsx failed: %v", err)
	}

	// Phase 7: Prove Native HMR
	t.Logf("==> [Phase 7] Proving native Vite HMR: waiting for DOM marker VIBEEASY_E2E_UPDATED without page reload")
	browserSession.WaitForHMR(t, "VIBEEASY_E2E_UPDATED", 30*time.Second)

	procsAfterHMR, err := app.Sandbox.Processes(ctx, actor, appID)
	if err != nil {
		t.Fatalf("inspect processes after HMR failed: %v", err)
	}
	var devAfter *sandbox.ProcessInfo
	for i := range procsAfterHMR {
		p := &procsAfterHMR[i]
		if p.Status == "running" && len(p.Command) == len(expectedArgv) {
			match := true
			for j := range expectedArgv {
				if p.Command[j] != expectedArgv[j] {
					match = false
					break
				}
			}
			if match {
				devAfter = p
				break
			}
		}
	}
	if devAfter == nil {
		t.Fatal("expected dev process still running after HMR")
	}
	if devAfter.ID != initialProcessHandle {
		t.Fatalf("DEV PROCESS WAS RESTARTED: initial Cloudflare handle %q != after HMR handle %q (HMR must not restart dev server)",
			initialProcessHandle, devAfter.ID)
	}
	t.Logf("==> Confirmed native HMR: Cloudflare process handle %q remained identical (PID %d)", initialProcessHandle, devAfter.PID)

	// Phase 8: Verify Dirty Git State
	t.Logf("==> [Phase 8] Verifying git status is dirty")
	statusRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "status", "--porcelain"},
	})
	if err != nil {
		t.Fatalf("exec git status failed: %v", err)
	}
	if !strings.Contains(statusRes.Stdout, "src/App.tsx") {
		t.Fatalf("expected git status to report src/App.tsx modified, got: %s", statusRes.Stdout)
	}

	// Phase 9: Checkpoint
	t.Logf("==> [Phase 9] Calling workspace.checkpoint")
	chk, err := app.Sandbox.Checkpoint(ctx, actor, appID, "E2E: update sandbox application")
	if err != nil {
		t.Fatalf("checkpoint failed: %v", err)
	}
	assertValidGitSHA(t, chk.CommitSHA)
	checkpointSHA := chk.CommitSHA
	t.Logf("==> Checkpoint returned durable Git SHA: %s", checkpointSHA)

	// Phase 10: Destroy Physical Sandbox. Recovery below is the durability proof:
	// fresh compute can only obtain checkpointSHA from the managed Git repository.
	t.Logf("==> [Phase 10] Calling DestroySandbox to remove physical compute")
	err = app.Sandbox.DestroySandbox(ctx, actor, appID)
	if err != nil {
		t.Fatalf("DestroySandbox failed: %v", err)
	}

	// Verify old process handle no longer resolves
	inspAfterDestroy, err := app.Sandbox.Inspect(ctx, actor, appID)
	if err != nil {
		t.Fatalf("inspect after destroy failed: %v", err)
	}
	if inspAfterDestroy.DevServer.ProcessID != nil && *inspAfterDestroy.DevServer.ProcessID == initialProcessHandle {
		t.Fatalf("old process handle %q still reported running after destroy", initialProcessHandle)
	}

	// Phase 11: Recover onto New Physical Compute
	t.Logf("==> [Phase 11] Calling Ensure to recover sandbox from Git")
	recoveredInfo, err := app.Sandbox.Ensure(ctx, actor, appID)
	if err != nil {
		t.Fatalf("recovery Ensure failed: %v", err)
	}
	if recoveredInfo.Status != "ready" {
		t.Fatalf("expected recovered sandbox status 'ready', got '%s'", recoveredInfo.Status)
	}

	recProcs, err := app.Sandbox.Processes(ctx, actor, appID)
	if err != nil {
		t.Fatalf("inspect recovered processes failed: %v", err)
	}
	var recDev *sandbox.ProcessInfo
	for i := range recProcs {
		p := &recProcs[i]
		if p.Status == "running" && len(p.Command) == len(expectedArgv) {
			match := true
			for j := range expectedArgv {
				if p.Command[j] != expectedArgv[j] {
					match = false
					break
				}
			}
			if match {
				recDev = p
				break
			}
		}
	}
	if recDev == nil {
		t.Fatal("expected running dev server process in recovered sandbox")
	}
	newProcessHandle := recDev.ID
	if newProcessHandle == initialProcessHandle {
		t.Fatalf("RECOVERY INVARIANT VIOLATION: expected new Cloudflare process handle on fresh container, but got same %q",
			initialProcessHandle)
	}
	t.Logf("==> Proved physical container replacement: old handle %q != new handle %q (PIDs: %d vs %d)",
		initialProcessHandle, newProcessHandle, initialProcessPID, recDev.PID)

	recSha, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "rev-parse", "HEAD"},
	})
	if err != nil {
		t.Fatalf("exec git rev-parse on recovered sandbox failed: %v", err)
	}
	if strings.TrimSpace(recSha.Stdout) != checkpointSHA {
		t.Fatalf("recovered HEAD SHA (%s) does not match checkpoint SHA (%s)",
			strings.TrimSpace(recSha.Stdout), checkpointSHA)
	}

	// Phase 12: Verify Recovered Application is live
	t.Logf("==> [Phase 12] Verifying recovered sandbox serves updated content via Playwright DOM verification")
	verifyDOMMarker(t, recoveredInfo.URL, "VIBEEASY_E2E_UPDATED", 45*time.Second)

	t.Log("==> Primary Golden Path Test Completed Successfully!")
}

// TestE2E_SandboxUncheckpointedChangesAreEphemeral verifies that uncheckpointed
// edits in physical compute are discarded upon physical destruction.
func TestE2E_SandboxUncheckpointedChangesAreEphemeral(t *testing.T) {
	cfg := loadCloudConfig(t)
	ctx := context.Background()

	app, ghClient, _, actor := createE2EApp(t, ctx, cfg)

	appName := fmt.Sprintf("ve-e2e-ephem-%d-%s", time.Now().Unix(), uuid.New().String()[:6])
	createdApp, _, err := app.Apps.Create(ctx, actor, apps.CreateAppCommand{Name: appName})
	if err != nil {
		t.Fatalf("apps.create failed: %v", err)
	}
	appID := createdApp.ID.String()

	t.Cleanup(func() {
		if t.Failed() {
			collectDiagnostics(t, app, actor, appID)
		}
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		_ = app.Sandbox.DestroySandbox(cleanupCtx, actor, appID)
		repoFullName := fmt.Sprintf("%s/app-%s", cfg.GitHubOrg, appID)
		if err := ghClient.DeleteRepository(cleanupCtx, repoFullName); err != nil {
			t.Logf("CLEANUP FAILURE: failed to delete GitHub repository %s: %v", repoFullName, err)
		}
	})

	// 1. Ensure sandbox
	info, err := app.Sandbox.Ensure(ctx, actor, appID)
	if err != nil {
		t.Fatalf("Ensure failed: %v", err)
	}
	verifyDOMMarker(t, info.URL, "VIBEEASY_E2E_INITIAL", 45*time.Second)

	// Record baseline SHA
	baseShaRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{Argv: []string{"git", "rev-parse", "HEAD"}})
	if err != nil {
		t.Fatalf("get baseline HEAD SHA failed: %v", err)
	}
	baselineSHA := strings.TrimSpace(baseShaRes.Stdout)

	// 2. Write uncheckpointed content
	existingContent, err := app.Sandbox.ReadFile(ctx, actor, appID, "src/App.tsx")
	if err != nil {
		t.Fatalf("read App.tsx failed: %v", err)
	}
	dirtyContent := strings.Replace(string(existingContent), "VIBEEASY_E2E_INITIAL", "VIBEEASY_E2E_UNCHECKPOINTED", 1)
	err = app.Sandbox.WriteFile(ctx, actor, appID, "src/App.tsx", []byte(dirtyContent))
	if err != nil {
		t.Fatalf("write dirty App.tsx failed: %v", err)
	}

	// Verify live app shows uncheckpointed content via Playwright DOM verification
	verifyDOMMarker(t, info.URL, "VIBEEASY_E2E_UNCHECKPOINTED", 30*time.Second)

	// DO NOT CHECKPOINT!

	// 3. Destroy physical Sandbox
	err = app.Sandbox.DestroySandbox(ctx, actor, appID)
	if err != nil {
		t.Fatalf("DestroySandbox failed: %v", err)
	}

	// 4. Recover
	recoveredInfo, err := app.Sandbox.Ensure(ctx, actor, appID)
	if err != nil {
		t.Fatalf("recovery Ensure failed: %v", err)
	}

	// 5. Verify baseline Git state restored
	recShaRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{Argv: []string{"git", "rev-parse", "HEAD"}})
	if err != nil {
		t.Fatalf("get recovered HEAD SHA failed: %v", err)
	}
	if strings.TrimSpace(recShaRes.Stdout) != baselineSHA {
		t.Fatalf("expected recovered HEAD SHA %s, got %s", baselineSHA, strings.TrimSpace(recShaRes.Stdout))
	}

	// Verify live app serves baseline marker and NOT uncheckpointed content
	verifyDOMMarker(t, recoveredInfo.URL, "VIBEEASY_E2E_INITIAL", 45*time.Second)
	t.Log("==> Uncheckpointed Changes Are Ephemeral Test Passed!")
}
