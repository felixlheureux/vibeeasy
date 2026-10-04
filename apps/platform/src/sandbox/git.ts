import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceSource } from "../ide/runtime.js";
import type { IOperationDeadline } from "./deadlines.js";
import {
  GIT_COMMAND_HEADROOM_MS,
  LocalGitSource,
  SOURCE_INITIALIZATION_MARKER,
} from "./local-git.js";
import type { SandboxIo } from "./native-io.js";
import {
  PROJECT_DIR,
  requireCommandCompletion,
  runCommand,
} from "./processes.js";
import { bootstrapTemplate } from "./template-bootstrap.js";

export { SOURCE_INITIALIZATION_MARKER } from "./local-git.js";

export interface CheckpointResult {
  commit_sha: string;
  branch: string;
}

export type WorkspaceSpec = WorkspaceSource;

export class GitManager {
  constructor(
    private readonly timing: RuntimeConfig["workspace"] = DEFAULT_RUNTIME_CONFIG.workspace,
  ) {}

  /** Hydrate only from an internal checkpoint or the exact selected template. */
  async hydrateWorkspace(
    sandbox: SandboxIo &
      Pick<
        import("./project-sandbox.js").ProjectSandbox,
        "restoreSource" | "verifySource"
      >,
    spec: WorkspaceSpec,
    deadline?: IOperationDeadline,
  ): Promise<void> {
    if (!spec.checkpoint) {
      await bootstrapTemplate(sandbox, spec, this.timing, deadline);
      return;
    }
    const { record, commitSha } = spec.checkpoint;
    const end =
      deadline?.deadlineMs ?? Date.now() + this.timing.gitOperationTimeoutMs;
    if ((await sandbox.exists(PROJECT_DIR, end)).exists) {
      // Reconcile an intact lost restore without replacing any existing source.
      await sandbox.verifySource(commitSha, end);
    } else {
      await sandbox.restoreSource(record, commitSha, end);
    }
    await sandbox.writeFile(
      `${PROJECT_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
      new TextEncoder().encode(JSON.stringify({ commitSha })),
      end,
    );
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

  async prepareLocalCheckpoint(
    sandbox: SandboxIo,
    message?: string | undefined,
    deadline?: IOperationDeadline,
  ): Promise<string> {
    return new LocalGitSource(sandbox, this.timing, deadline).prepare(message);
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
