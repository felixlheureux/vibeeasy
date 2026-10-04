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
export const LOCAL_SOURCE_BRANCH = "vibeeasy/dev";
export const GIT_COMMAND_HEADROOM_MS = 2_000;

/** Local source identity only: never fetches, configures or publishes a remote. */
export class LocalGitSource {
  constructor(
    private readonly sandbox: Pick<SandboxIo, "runCommand">,
    private readonly timing: RuntimeConfig["workspace"] = DEFAULT_RUNTIME_CONFIG.workspace,
    private readonly deadline?: IOperationDeadline,
  ) {}

  private async observe(argv: [string, ...string[]]): Promise<string> {
    this.deadline?.ensureHeadroom(GIT_COMMAND_HEADROOM_MS + 1);
    const result = await runCommand(this.sandbox, argv, {
      cwd: PROJECT_DIR,
      timeoutMs: Math.min(
        this.timing.gitOperationTimeoutMs,
        this.deadline
          ? this.deadline.remainingMs() - GIT_COMMAND_HEADROOM_MS
          : this.timing.gitOperationTimeoutMs,
      ),
      deadline: this.deadline,
      maxOutputBytes: 4096,
    });
    requireCommandCompletion(result);
    if (result.exit_code !== 0 || result.truncated)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("local_git_validation_failed"),
      });
    return result.stdout.trim();
  }

  async head(): Promise<string> {
    const sha = await this.observe([
      "git",
      "rev-parse",
      "--verify",
      "HEAD^{commit}",
    ]);
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Invalid local Git HEAD");
    return sha;
  }

  async verify(expectedSha: string): Promise<void> {
    if (!/^[0-9a-f]{40}$/.test(expectedSha))
      throw new TypeError("Invalid source SHA");
    if (
      (await this.observe(["git", "rev-parse", "--show-toplevel"])) !==
        PROJECT_DIR ||
      (await this.observe(["git", "rev-parse", "--absolute-git-dir"])) !==
        `${PROJECT_DIR}/.git` ||
      (await this.observe(["git", "branch", "--show-current"])) !==
        LOCAL_SOURCE_BRANCH ||
      (await this.head()) !== expectedSha ||
      (await this.observe([
        "git",
        "status",
        "--porcelain",
        "--untracked-files=all",
      ])) !== ""
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("local_source_identity_or_cleanliness_mismatch"),
      });
  }

  /** A backup must not omit a tracked file and still claim a clean exact source. */
  async verifyBackupPolicy(exclude: readonly string[]): Promise<void> {
    const omitted = await this.observe([
      "git",
      "ls-files",
      "--cached",
      "--ignored",
      "--exclude-standard",
      ...exclude.map((pattern) => `--exclude=${pattern}`),
    ]);
    if (omitted !== "")
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("tracked_source_excluded_from_backup"),
      });
  }

  async prepare(message?: string): Promise<string> {
    const branch = LOCAL_SOURCE_BRANCH;
    const { sandbox, deadline } = this;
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

    const localHeadSha = await this.head();
    await this.verify(localHeadSha);
    return localHeadSha;
  }
}
