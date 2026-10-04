import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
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
}
