import type { ISandbox } from "@cloudflare/sandbox";
import { APP_DIR, runCommand } from "./processes.js";

export interface CheckpointResult {
  commit_sha: string;
  branch: string;
}

export interface WorkspaceSpec {
  repository: string;
  branch: string;
}

export class GitManager {
  /**
   * Ensures the workspace Git working tree is hydrated and on the expected branch.
   * If physical compute woke cold, this transparently clones the repository.
   */
  async hydrateWorkspace(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    gitToken?: string | undefined
  ): Promise<void> {
    if (!spec.repository || spec.repository.trim() === "") {
      throw new Error("Repository URL is required for workspace hydration");
    }
    if (!spec.branch || spec.branch.trim() === "") {
      throw new Error("Branch name is required for workspace hydration");
    }

    await sandbox.mkdir(APP_DIR, { recursive: true });

    // Check if .git exists
    const checkGit = await runCommand(sandbox, ["test", "-d", `${APP_DIR}/.git`]);

    if (checkGit.exit_code !== 0) {
      // Working tree is empty / cold container: clone from authoritative source
      const cloneArgs: [string, ...string[]] = ["git"];
      if (gitToken) {
        const authHeader = `AUTHORIZATION: basic ${btoa("x-access-token:" + gitToken)}`;
        cloneArgs.push("-c", `http.extraheader=${authHeader}`);
      }
      cloneArgs.push("clone", "--branch", spec.branch, spec.repository, APP_DIR);

      const cloneRes = await runCommand(sandbox, cloneArgs);
      if (cloneRes.exit_code !== 0) {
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
    message?: string | undefined,
    gitToken?: string | undefined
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

      const pushArgs: [string, ...string[]] = ["git"];
      if (gitToken) {
        const authHeader = `AUTHORIZATION: basic ${btoa("x-access-token:" + gitToken)}`;
        pushArgs.push("-c", `http.extraheader=${authHeader}`);
      }
      pushArgs.push("push", "origin", `HEAD:${branch}`);

      const pushRes = await runCommand(sandbox, pushArgs, { cwd: APP_DIR });
      if (pushRes.exit_code !== 0) {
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
