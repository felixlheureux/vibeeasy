import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";
import type { SandboxIo } from "./native-io.js";
import {
  PROJECT_DIR,
  requireCommandCompletion,
  runCommand,
} from "./processes.js";

export const SOURCE_INITIALIZATION_MARKER = "vibeeasy-initializing.json";

const CLONE_STAGING_DIR = "/workspace/.vibeeasy-project-clone";
const PREPARED_MARKER = "/workspace/.vibeeasy-prepared.json";
const GIT_COMMAND_HEADROOM_MS = 2_000;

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
    sandbox: SandboxIo,
    spec: WorkspaceSpec,
    deadline?: IOperationDeadline,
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
    await sandbox.mkdir("/workspace", deadline?.deadlineMs);
    const command = async (
      operation: string,
      argv: [string, ...string[]],
      capMs = this.timing.gitOperationTimeoutMs,
      cwd = PROJECT_DIR,
      env?: Record<string, string>,
    ) => {
      const remaining = deadline ? deadline.deadlineMs - Date.now() : undefined;
      // Leave enough time to report the result and release the Project lease.
      if (deadline && (remaining ?? 0) <= GIT_COMMAND_HEADROOM_MS) {
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error(`git_${operation}_insufficient_deadline`),
          diagnostic: {
            git_operation: operation,
            remaining_ms: Math.max(0, remaining ?? 0),
            configured_timeout_ms: 0,
            git_timed_out: "not_started",
          },
        });
      }
      const timeoutMs = Math.min(
        capMs,
        (remaining ?? capMs) - (deadline ? GIT_COMMAND_HEADROOM_MS : 0),
      );
      const started = Date.now();
      try {
        const result = await runCommand(sandbox, argv, {
          cwd,
          env,
          timeoutMs,
          deadline,
          maxOutputBytes: 4096,
        });
        if (
          result.execution_outcome === "unknown" ||
          result.timed_out ||
          result.exit_code !== 0 ||
          result.truncated
        ) {
          const lowSpeed =
            !result.timed_out &&
            /operation too slow|less than .* bytes\/sec/i.test(result.stderr);
          const definiteGitFailure =
            result.execution_outcome === "completed" && result.exit_code !== 0;
          throw new VibeEasyError(
            (result.timed_out || result.execution_outcome === "unknown") &&
              !definiteGitFailure
              ? "workspace.outcome_unknown"
              : "workspace.unavailable",
            {
              cause: new Error(
                definiteGitFailure
                  ? `git_${operation}_exit_${result.exit_code}`
                  : result.timed_out
                    ? `git_${operation}_process_timeout`
                    : lowSpeed
                      ? `git_${operation}_low_speed_abort`
                      : `git_${operation}_exit_${result.exit_code}`,
              ),
              diagnostic: {
                git_operation: operation,
                configured_timeout_ms: timeoutMs,
                remaining_ms: Math.max(0, remaining ?? timeoutMs),
                phase_duration_ms: Date.now() - started,
                git_timed_out: result.timed_out ? "yes" : "no",
                git_exit_code: result.exit_code,
                provider_failure_kind: lowSpeed
                  ? "git_low_speed_abort"
                  : definiteGitFailure
                    ? "git_exit"
                    : result.timed_out
                      ? "process_timeout"
                      : "git_exit",
              },
            },
          );
        }
        return result.stdout.trim();
      } catch (error) {
        if (error instanceof VibeEasyError) throw error;
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: error,
          diagnostic: {
            git_operation: operation,
            configured_timeout_ms: timeoutMs,
            remaining_ms: Math.max(0, remaining ?? timeoutMs),
            phase_duration_ms: Date.now() - started,
            provider_failure_kind: "provider_interrupted",
          },
        });
      }
    };

    const exists = async (path: string) =>
      (await sandbox.exists(path, deadline?.deadlineMs)).exists;
    const markerExists = await exists(PREPARED_MARKER);
    const gitExists = await exists(`${PROJECT_DIR}/.git`);
    if (!gitExists) {
      // Only this reserved staging path is disposable. Never erase the actual
      // Project checkout: it may contain edits even without a prepared marker.
      if (await exists(CLONE_STAGING_DIR)) {
        if (markerExists)
          throw new Error(
            "Incomplete clone staging exists beside a prepared workspace",
          );
        await command(
          "staging_cleanup",
          ["rm", "-rf", "--", CLONE_STAGING_DIR],
          this.timing.gitOperationTimeoutMs,
          "/workspace",
        );
      }
      if (await exists(PROJECT_DIR)) {
        await command(
          "empty_target_check",
          ["rmdir", PROJECT_DIR],
          this.timing.gitOperationTimeoutMs,
          "/workspace",
        );
      }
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
        CLONE_STAGING_DIR,
      ];
      await command(
        "clone",
        cloneArgs,
        this.timing.gitCloneTimeoutMs,
        "/workspace",
      );
      const stagedHead = await command(
        "staging_head_verify",
        ["git", "rev-parse", "--verify", "HEAD^{commit}"],
        this.timing.gitOperationTimeoutMs,
        CLONE_STAGING_DIR,
      );
      const stagedRemoteHead = await command(
        "staging_remote_verify",
        [
          "git",
          "rev-parse",
          "--verify",
          `refs/remotes/origin/${spec.branch}^{commit}`,
        ],
        this.timing.gitOperationTimeoutMs,
        CLONE_STAGING_DIR,
      );
      if (stagedHead !== stagedRemoteHead)
        throw new Error("Cloned HEAD does not match fetched remote branch");
      const stagedRoot = await command(
        "staging_root_verify",
        ["git", "rev-parse", "--show-toplevel"],
        this.timing.gitOperationTimeoutMs,
        CLONE_STAGING_DIR,
      );
      if (stagedRoot !== CLONE_STAGING_DIR)
        throw new Error("Cloned checkout has wrong worktree root");
      const insideWorktree = await command(
        "staging_worktree_verify",
        ["git", "rev-parse", "--is-inside-work-tree"],
        this.timing.gitOperationTimeoutMs,
        CLONE_STAGING_DIR,
      );
      if (insideWorktree !== "true")
        throw new Error("Cloned checkout is not a Git worktree");
      const stagedChanges = await command(
        "staging_clean_verify",
        ["git", "status", "--porcelain"],
        this.timing.gitOperationTimeoutMs,
        CLONE_STAGING_DIR,
      );
      if (stagedChanges !== "") throw new Error("Cloned checkout is not clean");
      const stagedBranch = await command(
        "staging_branch_check",
        ["git", "branch", "--show-current"],
        this.timing.gitOperationTimeoutMs,
        CLONE_STAGING_DIR,
      );
      if (stagedBranch !== spec.branch)
        throw new Error("Cloned checkout has wrong branch");
      await sandbox.writeFile(
        `${CLONE_STAGING_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
        new TextEncoder().encode(JSON.stringify(spec)),
        deadline?.deadlineMs ?? Date.now() + this.timing.gitOperationTimeoutMs,
      );
      await command(
        "promote_clone",
        ["mv", "-T", "--", CLONE_STAGING_DIR, PROJECT_DIR],
        this.timing.gitOperationTimeoutMs,
        "/workspace",
      );
    } else {
      const currentBranch = await command("branch_check", [
        "git",
        "branch",
        "--show-current",
      ]);
      if (currentBranch !== spec.branch) {
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("unprepared_checkout_branch_mismatch"),
        });
      }
    }
    const root = await command("worktree_check", [
      "git",
      "rev-parse",
      "--show-toplevel",
    ]);
    if (root !== PROJECT_DIR)
      throw new Error("Git worktree root does not match Project directory");
    const branch = await command("branch_verify", [
      "git",
      "branch",
      "--show-current",
    ]);
    if (branch !== spec.branch)
      throw new Error("Git branch does not match Project branch");
    await command("head_verify", [
      "git",
      "rev-parse",
      "--verify",
      "HEAD^{commit}",
    ]);
  }

  async getHeadSha(
    sandbox: SandboxIo,
    deadline?: IOperationDeadline,
  ): Promise<string | null> {
    deadline?.ensureHeadroom(GIT_COMMAND_HEADROOM_MS + 1);
    const res = await runCommand(sandbox, ["git", "rev-parse", "HEAD"], {
      cwd: PROJECT_DIR,
      timeoutMs: Math.min(
        this.timing.gitOperationTimeoutMs,
        deadline
          ? deadline.remainingMs() - GIT_COMMAND_HEADROOM_MS
          : this.timing.gitOperationTimeoutMs,
      ),
      deadline,
    });
    requireCommandCompletion(res);
    if (
      !res.truncated &&
      res.execution_outcome === "completed" &&
      res.exit_code === 0 &&
      !res.timed_out &&
      /^[0-9a-f]{40}$/.test(res.stdout.trim())
    ) {
      return res.stdout.trim();
    }
    return null;
  }

  /** Freshly observe the managed remote branch before selecting a DB checkpoint. */
  async getHydratedRemoteSha(
    sandbox: SandboxIo,
    branch: string,
    deadline?: IOperationDeadline,
  ): Promise<string> {
    const command = async (argv: [string, ...string[]]) => {
      deadline?.ensureHeadroom(GIT_COMMAND_HEADROOM_MS + 1);
      const result = await runCommand(sandbox, argv, {
        cwd: PROJECT_DIR,
        timeoutMs: Math.min(
          this.timing.gitOperationTimeoutMs,
          deadline
            ? deadline.remainingMs() - GIT_COMMAND_HEADROOM_MS
            : this.timing.gitOperationTimeoutMs,
        ),
        deadline,
        maxOutputBytes: 256,
      });
      requireCommandCompletion(result);
      if (result.timed_out || result.exit_code !== 0 || result.truncated)
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("checkpoint_remote_observation_failed"),
        });
      return result.stdout.trim();
    };
    await command(["git", "fetch", "origin", branch]);
    const remoteSha = await command([
      "git",
      "rev-parse",
      "--verify",
      "FETCH_HEAD^{commit}",
    ]);
    const headSha = await this.getHeadSha(sandbox, deadline);
    if (!/^[a-f0-9]{40}$/.test(remoteSha) || headSha !== remoteSha)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("checkpoint_hydrated_source_mismatch"),
      });
    return remoteSha;
  }

  async prepareLocalCheckpoint(
    sandbox: SandboxIo,
    message?: string | undefined,
    deadline?: IOperationDeadline,
  ): Promise<string> {
    const branch = "vibeeasy/dev";
    const command = async (
      argv: [string, ...string[]],
      timeoutMs = this.timing.gitOperationTimeoutMs,
    ) => {
      deadline?.ensureHeadroom(GIT_COMMAND_HEADROOM_MS + 1);
      const result = await runCommand(sandbox, argv, {
        cwd: PROJECT_DIR,
        timeoutMs: Math.min(
          timeoutMs,
          deadline
            ? deadline.remainingMs() - GIT_COMMAND_HEADROOM_MS
            : timeoutMs,
        ),
        deadline,
      });
      requireCommandCompletion(result);
      if (result.truncated)
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("git_observation_truncated"),
        });
      return result;
    };

    const branchRes = await command(["git", "branch", "--show-current"]);
    if (branchRes.exit_code !== 0)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("git_branch_probe_failed"),
      });
    const currentBranch = branchRes.stdout.trim();
    if (currentBranch !== branch) {
      throw new Error(
        `Cannot checkpoint: workspace is on branch '${currentBranch}', expected '${branch}'`,
      );
    }

    const statusRes = await command(["git", "status", "--porcelain"]);
    if (statusRes.exit_code !== 0 || statusRes.timed_out) {
      throw new Error(
        `Git status failed with code ${statusRes.exit_code}: ${statusRes.stderr}`,
      );
    }

    if (statusRes.stdout.trim().length > 0) {
      const addRes = await command(["git", "add", "-A"]);
      if (addRes.exit_code !== 0 || addRes.timed_out) {
        throw new Error(
          `Git add failed with code ${addRes.exit_code}: ${addRes.stderr}`,
        );
      }

      const commitMsg =
        message && message.trim().length > 0
          ? message.trim()
          : "Workspace checkpoint";
      const commitRes = await command([
        "git",
        "-c",
        "user.name=VibeEasy Agent",
        "-c",
        "user.email=agent@vibeeasy.dev",
        "commit",
        "-m",
        commitMsg,
      ]);
      if (commitRes.exit_code !== 0 || commitRes.timed_out) {
        throw new Error(
          `Git commit failed with code ${commitRes.exit_code}: ${commitRes.stderr}`,
        );
      }
    }

    const localHeadSha = await this.getHeadSha(sandbox, deadline);
    if (!localHeadSha) {
      throw new Error("Failed to resolve HEAD commit SHA after checkpoint");
    }
    return localHeadSha;
  }

  async publishPreparedCheckpoint(
    sandbox: SandboxIo & {
      confirmPublication(sourceSha: string): Promise<void>;
    },
    expectedSha: string,
    deadline?: IOperationDeadline,
  ): Promise<CheckpointResult> {
    const branch = "vibeeasy/dev";
    const command = async (argv: [string, ...string[]]) => {
      deadline?.ensureHeadroom(GIT_COMMAND_HEADROOM_MS + 1);
      const result = await runCommand(sandbox, argv, {
        cwd: PROJECT_DIR,
        timeoutMs: Math.min(
          this.timing.gitOperationTimeoutMs,
          deadline
            ? deadline.remainingMs() - GIT_COMMAND_HEADROOM_MS
            : this.timing.gitOperationTimeoutMs,
        ),
        deadline,
      });
      requireCommandCompletion(result);
      if (result.truncated)
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("git_observation_truncated"),
        });
      return result;
    };
    const localHeadSha = await this.getHeadSha(sandbox, deadline);
    if (localHeadSha !== expectedSha || !/^[0-9a-f]{40}$/.test(expectedSha))
      throw new Error("Prepared checkpoint HEAD changed before publication");

    const fetchRes = await command(["git", "fetch", "origin", branch]);
    if (fetchRes.exit_code !== 0 || fetchRes.timed_out) {
      throw new Error(
        `Git fetch failed with code ${fetchRes.exit_code}: ${fetchRes.stderr || fetchRes.stdout}`,
      );
    }

    const remoteRefRes = await command(["git", "rev-parse", "FETCH_HEAD"]);
    const remoteSha =
      remoteRefRes.execution_outcome === "completed" &&
      remoteRefRes.exit_code === 0 &&
      !remoteRefRes.timed_out
        ? remoteRefRes.stdout.trim()
        : null;
    if (!remoteSha || !/^[0-9a-f]{40}$/.test(remoteSha))
      throw new Error("Remote checkpoint SHA could not be resolved");

    let pushFailure: unknown;
    if (remoteSha !== localHeadSha) {
      const ancestorCheck = await command([
        "git",
        "merge-base",
        "--is-ancestor",
        remoteSha,
        localHeadSha,
      ]);
      if (ancestorCheck.exit_code !== 0) {
        throw new Error(
          "Checkpoint conflict: remote vibeeasy/dev branch has diverged from local branch. Fast-forward push not possible.",
        );
      }

      // A lost push response is reconciled by the final remote observation.
      try {
        deadline?.ensureHeadroom(
          this.timing.gitOperationTimeoutMs + GIT_COMMAND_HEADROOM_MS,
        );
        const push = await command([
          "git",
          "push",
          "origin",
          `${expectedSha}:refs/heads/${branch}`,
        ]);
        if (push.exit_code !== 0 || push.timed_out)
          pushFailure = new Error(
            `Git push failed with code ${push.exit_code}: ${push.stderr || push.stdout}`,
          );
      } catch (error) {
        pushFailure = error;
      }
    }

    const verifyFetch = await command(["git", "fetch", "origin", branch]);
    if (verifyFetch.exit_code !== 0 || verifyFetch.timed_out)
      throw new Error(
        `Git remote verification fetch failed: ${verifyFetch.stderr || verifyFetch.stdout}`,
        pushFailure ? { cause: pushFailure } : undefined,
      );
    const verifyShaRes = await command(["git", "rev-parse", "FETCH_HEAD"]);
    const verifiedRemoteSha =
      verifyShaRes.execution_outcome === "completed" &&
      verifyShaRes.exit_code === 0 &&
      !verifyShaRes.timed_out
        ? verifyShaRes.stdout.trim()
        : null;
    if (
      verifiedRemoteSha !== expectedSha ||
      !/^[0-9a-f]{40}$/.test(verifiedRemoteSha ?? "")
    )
      throw new Error(
        `Remote durability verification failed: expected ${expectedSha}, got ${verifiedRemoteSha}`,
        pushFailure ? { cause: pushFailure } : undefined,
      );

    await sandbox.confirmPublication(expectedSha);
    return { commit_sha: localHeadSha, branch };
  }
}
