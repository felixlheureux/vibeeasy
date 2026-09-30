import type { ISandbox } from "@cloudflare/sandbox";
import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";
import type { DevelopmentDbImporter } from "../ide/development-db-restore.js";
import type { IOperationDeadline } from "./deadlines.js";
import {
  LOCAL_D1_PERSIST_PATH,
  PROJECT_DIR,
  quiesceDevServer,
  runCommand,
} from "./processes.js";

const RESET_LOCAL_DB = `
  const fs = require('node:fs');
  const root = '/workspace/.vibeeasy';
  const target = process.argv[1];
  if (target !== root + '/d1') throw Error('restore_target_invalid');
  const parent = fs.lstatSync(root);
  if (!parent.isDirectory() || parent.isSymbolicLink() || fs.realpathSync(root) !== root) throw Error('restore_root_unsafe');
  if (fs.existsSync(target)) {
    const stat = fs.lstatSync(target);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('restore_target_unsafe');
    fs.rmSync(target, { recursive: true });
  }
  fs.mkdirSync(target, { mode: 0o700 });
`;

/** Replaces only the VibeEasy-owned local D1 root before every import attempt. */
export class SandboxDevelopmentDbImporter implements DevelopmentDbImporter {
  constructor(
    private readonly sandboxForProject: (projectId: string) => ISandbox,
    private readonly config: Pick<
      RuntimeConfig,
      "workspace" | "snapshots"
    > = DEFAULT_RUNTIME_CONFIG,
  ) {}

  async importVerifiedSql(
    projectId: string,
    path: string,
    deadline?: IOperationDeadline,
  ): Promise<void> {
    if (
      !/^\/workspace\/\.vibeeasy\/snapshot-transfer\/[0-9a-f-]{36}\/restore\.sql$/.test(
        path,
      )
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("snapshot_restore_path_invalid"),
      });
    const sandbox = this.sandboxForProject(projectId);
    await quiesceDevServer(
      sandbox,
      deadline?.remainingMs(this.config.workspace.devServerReadyTimeoutMs) ??
        this.config.workspace.devServerReadyTimeoutMs,
    );
    deadline?.ensureHeadroom();
    await sandbox.mkdir("/workspace/.vibeeasy", { recursive: true });
    const reset = await runCommand(
      sandbox,
      ["node", "-e", RESET_LOCAL_DB, LOCAL_D1_PERSIST_PATH],
      {
        cwd: PROJECT_DIR,
        timeoutMs:
          deadline?.remainingMs(
            this.config.snapshots.snapshotImportTimeoutMs,
          ) ?? this.config.snapshots.snapshotImportTimeoutMs,
        deadline,
        maxOutputBytes: 128,
      },
    );
    if (reset.timed_out || reset.exit_code !== 0)
      throw new VibeEasyError(
        reset.timed_out ? "workspace.outcome_unknown" : "workspace.unavailable",
        {
          cause: new Error("snapshot_restore_reset_failed"),
        },
      );
    deadline?.ensureHeadroom();
    const imported = await runCommand(
      sandbox,
      [
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--yes",
        `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
        `--file=${path}`,
      ],
      {
        cwd: PROJECT_DIR,
        env: { CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
        timeoutMs:
          deadline?.remainingMs(
            this.config.snapshots.snapshotImportTimeoutMs,
          ) ?? this.config.snapshots.snapshotImportTimeoutMs,
        deadline,
        maxOutputBytes: 256,
      },
    );
    if (imported.timed_out || imported.exit_code !== 0)
      throw new VibeEasyError(
        imported.timed_out
          ? "workspace.outcome_unknown"
          : "workspace.unavailable",
        {
          cause: new Error("snapshot_restore_import_failed"),
        },
      );
  }
}
