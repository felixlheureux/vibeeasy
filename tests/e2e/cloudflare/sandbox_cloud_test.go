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

	// Phase 2: Inspect internal repository record and GitHub
	t.Logf("==> [Phase 2] Inspecting internal repository record and GitHub structure")
	repo, err := app.Repositories.GetByAppID(ctx, createdApp.ID)
	if err != nil {
		t.Fatalf("get repository record by app ID: %v", err)
	}

	remoteDevCommit, err := ghClient.GetCommit(ctx, repo.ProviderRepositoryID, "refs/heads/vibeeasy/dev")
	if err != nil {
		t.Fatalf("resolve remote vibeeasy/dev branch commit on GitHub: %v", err)
	}
	assertValidGitSHA(t, remoteDevCommit.SHA)
	bootstrapSHA := remoteDevCommit.SHA
	t.Logf("==> Remote vibeeasy/dev SHA: %s", bootstrapSHA)

	remoteMainCommit, err := ghClient.GetCommit(ctx, repo.ProviderRepositoryID, "refs/heads/main")
	if err != nil {
		t.Fatalf("resolve remote main branch commit on GitHub: %v", err)
	}
	if remoteMainCommit.SHA != bootstrapSHA {
		t.Fatalf("expected main and vibeeasy/dev to point at same bootstrap commit (%s != %s)",
			remoteMainCommit.SHA, bootstrapSHA)
	}

	// Phase 3: Start Real Sandbox via Ensure
	t.Logf("==> [Phase 3] Calling Ensure(app_id)")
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
	t.Logf("==> Sandbox ready at URL: %s", info.URL)

	// Phase 4: Verify Hydration inside physical Sandbox
	t.Logf("==> [Phase 4] Verifying hydration inside physical Sandbox compute")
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
	if strings.TrimSpace(shaRes.Stdout) != bootstrapSHA {
		t.Fatalf("expected workspace HEAD SHA %s, got %s", bootstrapSHA, strings.TrimSpace(shaRes.Stdout))
	}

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

	// Phase 5: Verify Dev Process
	t.Logf("==> [Phase 5] Verifying running development server process")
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

	// Phase 6: Verify Initial Application HTTP response via Playwright
	t.Logf("==> [Phase 6] Opening Playwright browser session for initial marker VIBEEASY_E2E_INITIAL")
	browserSession := startPlaywrightSession(t, info.URL, "VIBEEASY_E2E_INITIAL", 45*time.Second)
	defer browserSession.Close()

	// Phase 7: Modify Application Source (Phase F)
	t.Logf("==> [Phase 7] Modifying application via workspace.write")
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

	// Phase 8: Prove Native HMR (Phase G)
	t.Logf("==> [Phase 8] Proving native Vite HMR: waiting for DOM marker VIBEEASY_E2E_UPDATED without page reload")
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

	// Phase 9: Verify Dirty Git State (Phase H)
	t.Logf("==> [Phase 9] Verifying git status is dirty")
	statusRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "status", "--porcelain"},
	})
	if err != nil {
		t.Fatalf("exec git status failed: %v", err)
	}
	if !strings.Contains(statusRes.Stdout, "src/App.tsx") {
		t.Fatalf("expected git status to report src/App.tsx modified, got: %s", statusRes.Stdout)
	}

	// Phase 10: Checkpoint (Phase I)
	t.Logf("==> [Phase 10] Calling workspace.checkpoint")
	chk, err := app.Sandbox.Checkpoint(ctx, actor, appID, "E2E: update sandbox application")
	if err != nil {
		t.Fatalf("checkpoint failed: %v", err)
	}
	assertValidGitSHA(t, chk.CommitSHA)
	checkpointSHA := chk.CommitSHA
	t.Logf("==> Checkpoint returned durable Git SHA: %s", checkpointSHA)

	// Phase 11: Verify Remote Git Durability on GitHub (Phase J)
	t.Logf("==> [Phase 11] Verifying durable commit exists on GitHub vibeeasy/dev")
	remoteUpdatedCommit, err := ghClient.GetCommit(ctx, repo.ProviderRepositoryID, "refs/heads/vibeeasy/dev")
	if err != nil {
		t.Fatalf("get remote dev commit from GitHub: %v", err)
	}
	if remoteUpdatedCommit.SHA != checkpointSHA {
		t.Fatalf("remote dev branch SHA on GitHub (%s) does not match checkpoint SHA (%s)",
			remoteUpdatedCommit.SHA, checkpointSHA)
	}
	if remoteUpdatedCommit.Message != "E2E: update sandbox application" {
		t.Fatalf("unexpected remote commit message: %s", remoteUpdatedCommit.Message)
	}

	// Phase 12: Destroy Physical Sandbox (Phase K)
	t.Logf("==> [Phase 12] Calling DestroySandbox to remove physical compute")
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

	// Phase 13: Recover onto New Physical Compute (Phase L)
	t.Logf("==> [Phase 13] Calling Ensure to recover sandbox from Git")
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

	// Phase 14: Verify Recovered Application is live (Phase M)
	t.Logf("==> [Phase 14] Verifying recovered sandbox serves updated content via Playwright DOM verification")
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
			t.Logf("CLEANUP FAILURE: failed to delete GitHub repository %s: %v. Please remove manually.", repoFullName, err)
		} else {
			t.Logf("==> Successfully deleted GitHub repository %s", repoFullName)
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

// TestE2E_SandboxExecHydratesColdWorkspace verifies that executing commands or
// reading files on cold/destroyed compute transparently hydrates the workspace.
func TestE2E_SandboxExecHydratesColdWorkspace(t *testing.T) {
	cfg := loadCloudConfig(t)
	ctx := context.Background()

	app, ghClient, _, actor := createE2EApp(t, ctx, cfg)

	appName := fmt.Sprintf("ve-e2e-cold-%d-%s", time.Now().Unix(), uuid.New().String()[:6])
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
			t.Logf("CLEANUP FAILURE: failed to delete GitHub repository %s: %v. Please remove manually.", repoFullName, err)
		} else {
			t.Logf("==> Successfully deleted GitHub repository %s", repoFullName)
		}
	})

	// 1. Initial ensure to bootstrap
	_, err = app.Sandbox.Ensure(ctx, actor, appID)
	if err != nil {
		t.Fatalf("Ensure failed: %v", err)
	}

	shaRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{Argv: []string{"git", "rev-parse", "HEAD"}})
	if err != nil {
		t.Fatalf("get HEAD SHA failed: %v", err)
	}
	expectedSHA := strings.TrimSpace(shaRes.Stdout)

	// 2. Destroy physical compute
	err = app.Sandbox.DestroySandbox(ctx, actor, appID)
	if err != nil {
		t.Fatalf("DestroySandbox failed: %v", err)
	}

	// 3. Without calling Ensure, execute workspace.exec -> must trigger transparent cold hydration
	coldExecRes, err := app.Sandbox.Exec(ctx, actor, appID, sandbox.ExecRequest{
		Argv: []string{"git", "rev-parse", "HEAD"},
	})
	if err != nil {
		t.Fatalf("cold workspace.exec failed: %v", err)
	}
	if coldExecRes.ExitCode != 0 {
		t.Fatalf("cold workspace.exec non-zero exit: %+v", coldExecRes)
	}
	if strings.TrimSpace(coldExecRes.Stdout) != expectedSHA {
		t.Fatalf("expected cold exec to report HEAD SHA %s, got %s", expectedSHA, strings.TrimSpace(coldExecRes.Stdout))
	}

	// 4. Destroy again, then verify workspace.read triggers transparent cold hydration
	err = app.Sandbox.DestroySandbox(ctx, actor, appID)
	if err != nil {
		t.Fatalf("second DestroySandbox failed: %v", err)
	}

	content, err := app.Sandbox.ReadFile(ctx, actor, appID, "src/App.tsx")
	if err != nil {
		t.Fatalf("cold workspace.read failed: %v", err)
	}
	if !strings.Contains(string(content), "VIBEEASY_E2E_INITIAL") {
		t.Fatalf("expected read file to return starter content, got: %s", string(content))
	}

	t.Log("==> Cold Workspace Hydration Test Passed!")
}
