import type { ISandbox } from "@cloudflare/sandbox";
import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";
import { PROJECT_DIR, runCommand } from "./processes.js";

export interface CheckpointResult {
  commit_sha: string;
  branch: string;
}

export interface WorkspaceSpec {
  repository_full_name: string;
  branch: string;
  /** Numeric GitHub repository ID. Used for scoped installation tokens without re-querying GitHub. */
  repository_id: number;
}

export class GitManager {
  constructor(
    private readonly timing: RuntimeConfig["workspace"] = DEFAULT_RUNTIME_CONFIG.workspace,
  ) {}

  /**
   * Ensures the project workspace Git working tree is hydrated and on the expected branch.
   * If physical compute woke cold, this transparently clones the repository.
   * Container processes run clean Git commands with no credentials in argv.
   */
  async hydrateWorkspace(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
  ): Promise<void> {
    if (!spec.repository_full_name || spec.repository_full_name.trim() === "") {
      throw new Error(
        "repository_full_name is required for workspace hydration",
      );
    }
    if (!spec.branch || spec.branch.trim() === "") {
      throw new Error("branch is required for workspace hydration");
    }

    const cloneURL = `http://github.com/${spec.repository_full_name}.git`;
    await sandbox.mkdir(PROJECT_DIR, { recursive: true });

    const checkGit = await runCommand(sandbox, [
      "test",
      "-d",
      `${PROJECT_DIR}/.git`,
    ]);
    if (checkGit.timed_out) {
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("git_command_timed_out"),
      });
    }

    if (checkGit.exit_code !== 0) {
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
        PROJECT_DIR,
      ];

      const cloneRes = await runCommand(sandbox, cloneArgs, {
        timeoutMs: this.timing.gitCloneTimeoutMs,
      });
      if (cloneRes.timed_out) {
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("git_command_timed_out"),
        });
      }
      if (cloneRes.exit_code !== 0) {
        throw new Error(`Git clone failed with code ${cloneRes.exit_code}`);
      }
    } else {
      const branchRes = await runCommand(
        sandbox,
        ["git", "branch", "--show-current"],
        { cwd: PROJECT_DIR },
      );
      if (branchRes.timed_out) {
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("git_command_timed_out"),
        });
      }
      const currentBranch = branchRes.stdout.trim();
      if (currentBranch !== spec.branch) {
        const checkoutRes = await runCommand(
          sandbox,
          ["git", "checkout", spec.branch],
          { cwd: PROJECT_DIR },
        );
        if (checkoutRes.timed_out) {
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("git_command_timed_out"),
          });
        }
        if (checkoutRes.exit_code !== 0) {
          throw new Error(
            `Git checkout failed with code ${checkoutRes.exit_code}`,
          );
        }
      }
    }
  }

  async getHeadSha(sandbox: ISandbox): Promise<string | null> {
    const res = await runCommand(sandbox, ["git", "rev-parse", "HEAD"], {
      cwd: PROJECT_DIR,
    });
    if (res.exit_code === 0 && res.stdout.trim().length > 0) {
      return res.stdout.trim();
    }
    return null;
  }

  async checkpoint(
    sandbox: ISandbox,
    message?: string | undefined,
  ): Promise<CheckpointResult> {
    const branch = "vibeeasy/dev";

    const branchRes = await runCommand(
      sandbox,
      ["git", "branch", "--show-current"],
      { cwd: PROJECT_DIR },
    );
    const currentBranch = branchRes.stdout.trim();
    if (currentBranch !== branch) {
      throw new Error(
        `Cannot checkpoint: workspace is on branch '${currentBranch}', expected '${branch}'`,
      );
    }

    const statusRes = await runCommand(
      sandbox,
      ["git", "status", "--porcelain"],
      { cwd: PROJECT_DIR },
    );
    if (statusRes.exit_code !== 0) {
      throw new Error(
        `Git status failed with code ${statusRes.exit_code}: ${statusRes.stderr}`,
      );
    }

    if (statusRes.stdout.trim().length > 0) {
      const addRes = await runCommand(sandbox, ["git", "add", "-A"], {
        cwd: PROJECT_DIR,
      });
      if (addRes.exit_code !== 0) {
        throw new Error(
          `Git add failed with code ${addRes.exit_code}: ${addRes.stderr}`,
        );
      }

      const commitMsg =
        message && message.trim().length > 0
          ? message.trim()
          : "Workspace checkpoint";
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
        { cwd: PROJECT_DIR },
      );
      if (commitRes.exit_code !== 0) {
        throw new Error(
          `Git commit failed with code ${commitRes.exit_code}: ${commitRes.stderr}`,
        );
      }
    }

    const localHeadSha = await this.getHeadSha(sandbox);
    if (!localHeadSha) {
      throw new Error("Failed to resolve HEAD commit SHA after checkpoint");
    }

    const fetchRes = await runCommand(
      sandbox,
      ["git", "fetch", "origin", branch],
      { cwd: PROJECT_DIR, timeoutMs: this.timing.gitOperationTimeoutMs },
    );
    if (fetchRes.exit_code !== 0) {
      throw new Error(
        `Git fetch failed with code ${fetchRes.exit_code}: ${fetchRes.stderr || fetchRes.stdout}`,
      );
    }

    const remoteRefRes = await runCommand(
      sandbox,
      ["git", "rev-parse", "FETCH_HEAD"],
      { cwd: PROJECT_DIR },
    );
    const remoteSha =
      remoteRefRes.exit_code === 0 ? remoteRefRes.stdout.trim() : null;

    if (remoteSha && remoteSha !== localHeadSha) {
      const ancestorCheck = await runCommand(
        sandbox,
        ["git", "merge-base", "--is-ancestor", remoteSha, localHeadSha],
        { cwd: PROJECT_DIR },
      );
      if (ancestorCheck.exit_code !== 0) {
        throw new Error(
          "Checkpoint conflict: remote vibeeasy/dev branch has diverged from local branch. Fast-forward push not possible.",
        );
      }

      const pushRes = await runCommand(
        sandbox,
        ["git", "push", "origin", `HEAD:${branch}`],
        { cwd: PROJECT_DIR, timeoutMs: this.timing.gitOperationTimeoutMs },
      );
      if (pushRes.exit_code !== 0) {
        throw new Error(
          `Git push failed with code ${pushRes.exit_code}: ${pushRes.stderr || pushRes.stdout}`,
        );
      }

      const verifyFetch = await runCommand(
        sandbox,
        ["git", "fetch", "origin", branch],
        { cwd: PROJECT_DIR, timeoutMs: this.timing.gitOperationTimeoutMs },
      );
      if (verifyFetch.exit_code !== 0) {
        throw new Error(
          `Git remote verification fetch failed: ${verifyFetch.stderr || verifyFetch.stdout}`,
        );
      }

      const verifyShaRes = await runCommand(
        sandbox,
        ["git", "rev-parse", "FETCH_HEAD"],
        { cwd: PROJECT_DIR },
      );
      const verifiedRemoteSha =
        verifyShaRes.exit_code === 0 ? verifyShaRes.stdout.trim() : null;
      if (verifiedRemoteSha !== localHeadSha) {
        throw new Error(
          `Remote durability verification failed: expected ${localHeadSha}, got ${verifiedRemoteSha}`,
        );
      }
    }

    return { commit_sha: localHeadSha, branch };
  }
}
