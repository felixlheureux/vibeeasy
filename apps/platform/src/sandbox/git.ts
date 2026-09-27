import type { ISandbox } from "@cloudflare/sandbox";
import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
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
  template_snapshot?: {
    backup_handle: unknown;
    runtime_compatibility_version: number;
  };
  project_snapshot?: {
    source_sha: string;
    dependency_fingerprint: string;
    backup_handle: unknown;
    runtime_compatibility_version: number;
  };
}

export class GitManager {
  constructor(
    private readonly timing: RuntimeConfig["workspace"] = DEFAULT_RUNTIME_CONFIG.workspace,
  ) {}

  /** Attach a restored, Git-free template tree to the generated Project branch. */
  async attachRestoredTemplate(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    directory: string,
  ): Promise<boolean> {
    const command = async (argv: [string, ...string[]]) =>
      runCommand(sandbox, argv, {
        cwd: directory,
        timeoutMs: this.timing.gitOperationTimeoutMs,
      });
    const gitCheck = await runCommand(sandbox, [
      "test",
      "-e",
      `${directory}/.git`,
    ]);
    const gitLink = await runCommand(sandbox, [
      "test",
      "-L",
      `${directory}/.git`,
    ]);
    const depsCheck = await runCommand(sandbox, [
      "test",
      "-d",
      `${directory}/node_modules`,
    ]);
    const packageCheck = await runCommand(sandbox, [
      "test",
      "-f",
      `${directory}/package.json`,
    ]);
    const lockCheck = await runCommand(sandbox, [
      "test",
      "-f",
      `${directory}/pnpm-lock.yaml`,
    ]);
    if (
      gitCheck.exit_code !== 1 ||
      gitLink.exit_code !== 1 ||
      depsCheck.exit_code !== 0 ||
      packageCheck.exit_code !== 0 ||
      lockCheck.exit_code !== 0
    )
      return false;

    const remote = `http://github.com/${spec.repository_full_name}.git`;
    const steps: [string, ...string[]][] = [
      ["git", "init", "-b", spec.branch],
      ["git", "remote", "add", "origin", remote],
      [
        "git",
        "fetch",
        "origin",
        `refs/heads/${spec.branch}:refs/remotes/origin/${spec.branch}`,
      ],
      ["git", "update-ref", `refs/heads/${spec.branch}`, "FETCH_HEAD"],
      ["git", "read-tree", "FETCH_HEAD"],
      ["git", "branch", "--set-upstream-to", `origin/${spec.branch}`],
    ];
    for (const argv of steps) {
      const result = await command(argv);
      if (result.exit_code !== 0 || result.timed_out || result.truncated)
        return false;
    }
    const diff = await command(["git", "diff", "--quiet", "--exit-code"]);
    if (diff.exit_code !== 0 || diff.timed_out) return false;
    const extra = await command([
      "git",
      "ls-files",
      "--others",
      "--exclude-standard",
    ]);
    if (
      extra.exit_code !== 0 ||
      extra.timed_out ||
      extra.truncated ||
      extra.stdout
    )
      return false;
    const head = await command(["git", "rev-parse", "HEAD"]);
    const fetched = await command(["git", "rev-parse", "FETCH_HEAD"]);
    return (
      head.exit_code === 0 &&
      fetched.exit_code === 0 &&
      /^[0-9a-f]{40}$/.test(head.stdout.trim()) &&
      head.stdout.trim() === fetched.stdout.trim()
    );
  }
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
      if (cloneRes.exit_code !== 0) {
        throw new Error(
          `Git clone failed with code ${cloneRes.exit_code}: ${cloneRes.stderr || cloneRes.stdout}`,
        );
      }
    } else {
      const branchRes = await runCommand(
        sandbox,
        ["git", "branch", "--show-current"],
        { cwd: PROJECT_DIR },
      );
      const currentBranch = branchRes.stdout.trim();
      if (currentBranch !== spec.branch) {
        const checkoutRes = await runCommand(
          sandbox,
          ["git", "checkout", spec.branch],
          { cwd: PROJECT_DIR },
        );
        if (checkoutRes.exit_code !== 0) {
          throw new Error(
            `Git checkout failed with code ${checkoutRes.exit_code}: ${checkoutRes.stderr || checkoutRes.stdout}`,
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
