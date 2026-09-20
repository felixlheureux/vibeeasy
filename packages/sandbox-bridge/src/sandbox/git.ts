import type { ISandbox } from "@cloudflare/sandbox";
import { APP_DIR, runCommand, type ExecResult } from "./processes.js";

export interface CheckpointResult {
  commit_sha: string;
  branch: string;
}

export interface WorkspaceSpec {
  repository_full_name: string;
  branch: string;
}

export class GitManager {
  /**
   * Ensures the workspace Git working tree is hydrated and on the expected branch.
   * If physical compute woke cold, this transparently clones the repository.
   * Container processes run clean Git commands with no credentials in argv.
   */
  async hydrateWorkspace(
    sandbox: ISandbox,
    spec: WorkspaceSpec
  ): Promise<void> {
    if (!spec.repository_full_name || spec.repository_full_name.trim() === "") {
      throw new Error("repository_full_name is required for workspace hydration");
    }
    if (!spec.branch || spec.branch.trim() === "") {
      throw new Error("branch is required for workspace hydration");
    }

    // Use cleartext http:// so container supervisor intercepts outbound traffic on port 80.
    // The Worker authenticatedGithubHandler rewrites to https:// and injects credentials.
    const cloneURL = `http://github.com/${spec.repository_full_name}.git`;
    await sandbox.mkdir(APP_DIR, { recursive: true });

    // Check if .git exists
    const checkGit = await runCommand(sandbox, ["test", "-d", `${APP_DIR}/.git`]);

    if (checkGit.exit_code !== 0) {
      // Clean clone without credentials in argv.
      // Trusted Cloudflare outbound handler injects credentials outside container.
      const cloneArgs: [string, ...string[]] = [
        "git",
        "-c",
        "http.lowSpeedLimit=1000",
        "-c",
        "http.lowSpeedTime=10",
        "clone",
        "--branch",
        spec.branch,
        cloneURL,
        APP_DIR,
      ];

      let cloneRes: ExecResult | null = null;
      const maxCloneAttempts = 3;
      for (let attempt = 1; attempt <= maxCloneAttempts; attempt++) {
        cloneRes = await runCommand(sandbox, cloneArgs, { timeoutMs: 25_000 });
        if (cloneRes.exit_code === 0) {
          break;
        }
        const errText = `${cloneRes.stderr} ${cloneRes.stdout}`;
        const isTransient =
          cloneRes.timed_out ||
          errText.includes("429") ||
          errText.includes("503") ||
          errText.includes("hung up") ||
          errText.includes("timed out") ||
          errText.includes("RPC failed") ||
          errText.includes("Connection reset");

        if (isTransient && attempt < maxCloneAttempts) {
          // Clean up partial working directory before retry
          await runCommand(sandbox, ["rm", "-rf", APP_DIR]);
          await sandbox.mkdir(APP_DIR, { recursive: true });
          await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
          continue;
        }
        throw new Error(`Git clone failed with code ${cloneRes.exit_code}: ${cloneRes.stderr || cloneRes.stdout}`);
      }
    } else {
      // Ensure we are on the expected development branch
      const branchRes = await runCommand(sandbox, ["git", "branch", "--show-current"], { cwd: APP_DIR });
      const currentBranch = branchRes.stdout.trim();
      if (currentBranch !== spec.branch) {
        const checkoutRes = await runCommand(sandbox, ["git", "checkout", spec.branch], { cwd: APP_DIR });
        if (checkoutRes.exit_code !== 0) {
          throw new Error(`Git checkout failed with code ${checkoutRes.exit_code}: ${checkoutRes.stderr || checkoutRes.stdout}`);
        }
      }
    }
  }

  /**
   * Returns current HEAD commit SHA.
   */
  async getHeadSha(sandbox: ISandbox): Promise<string | null> {
    const res = await runCommand(sandbox, ["git", "rev-parse", "HEAD"], { cwd: APP_DIR });
    if (res.exit_code === 0 && res.stdout.trim().length > 0) {
      return res.stdout.trim();
    }
    return null;
  }

  /**
   * Checkpoints changes to vibeeasy/dev:
   * 1. Checks git status --porcelain
   * 2. If clean, returns current HEAD
   * 3. If dirty, runs git add, commit, push origin HEAD:vibeeasy/dev, and rev-parse HEAD
   * Fails strictly on any non-zero exit code.
   */
  async checkpoint(
    sandbox: ISandbox,
    message?: string | undefined
  ): Promise<CheckpointResult> {
    const branch = "vibeeasy/dev";

    // 1. Verify working tree is on vibeeasy/dev
    const branchRes = await runCommand(sandbox, ["git", "branch", "--show-current"], { cwd: APP_DIR });
    const currentBranch = branchRes.stdout.trim();
    if (currentBranch !== branch) {
      throw new Error(`Cannot checkpoint: workspace is on branch '${currentBranch}', expected '${branch}'`);
    }

    // 2. Check status
    const statusRes = await runCommand(sandbox, ["git", "status", "--porcelain"], { cwd: APP_DIR });
    if (statusRes.exit_code !== 0) {
      throw new Error(`Git status failed with code ${statusRes.exit_code}: ${statusRes.stderr}`);
    }

    if (statusRes.stdout.trim().length > 0) {
      // Working tree is dirty: commit and push
      const addRes = await runCommand(sandbox, ["git", "add", "-A"], { cwd: APP_DIR });
      if (addRes.exit_code !== 0) {
        throw new Error(`Git add failed with code ${addRes.exit_code}: ${addRes.stderr}`);
      }

      const commitMsg = message && message.trim().length > 0 ? message.trim() : "Workspace checkpoint";
      const commitRes = await runCommand(
        sandbox,
        [
          "git",
          "-c",
          "user.name=VibeEasy Agent",
          "-c",
          "user.email=agent@vibeeasy.dev",
          "commit",
          "-m",
          commitMsg,
        ],
        { cwd: APP_DIR }
      );
      if (commitRes.exit_code !== 0) {
        throw new Error(`Git commit failed with code ${commitRes.exit_code}: ${commitRes.stderr}`);
      }

      // Push without credentials in argv
      const pushArgs: [string, ...string[]] = ["git", "push", "origin", `HEAD:${branch}`];
      let pushRes: ExecResult | null = null;
      const maxPushAttempts = 4;
      for (let attempt = 1; attempt <= maxPushAttempts; attempt++) {
        pushRes = await runCommand(sandbox, pushArgs, { cwd: APP_DIR });
        if (pushRes.exit_code === 0) {
          break;
        }
        const errText = `${pushRes.stderr} ${pushRes.stdout}`;
        const isTransient =
          errText.includes("429") ||
          errText.includes("503") ||
          errText.includes("hung up") ||
          errText.includes("timed out") ||
          errText.includes("RPC failed") ||
          errText.includes("Connection reset");

        if (isTransient && attempt < maxPushAttempts) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
          continue;
        }
        throw new Error(`Git push failed with code ${pushRes.exit_code}: ${pushRes.stderr || pushRes.stdout}`);
      }
    }

    // 3. Return verified real HEAD SHA
    const headSha = await this.getHeadSha(sandbox);
    if (!headSha) {
      throw new Error("Failed to resolve HEAD commit SHA after checkpoint");
    }

    return { commit_sha: headSha, branch };
  }
}
