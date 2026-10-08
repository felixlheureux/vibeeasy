import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { boundedSnapshotStream } from "../development-db-snapshots/stream.js";
import type {
  DevelopmentDbSnapshotRuntime,
  SqlArtifact,
} from "../development-db-snapshots/types.js";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";
import { localD1Fingerprint } from "./local-d1.js";
import type { SandboxIo } from "./native-io.js";
import {
  LOCAL_D1_PERSIST_PATH,
  PROJECT_DIR,
  requireCommandCompletion,
  runCommand,
} from "./processes.js";

const SNAPSHOT_TEMP_ROOT = "/workspace/.vibeeasy/snapshot-transfer";
// Query only a boolean: schema SQL and customer data must never leave the runtime.
const VIRTUAL_TABLE_QUERY =
  "SELECT 1 AS unsupported FROM pragma_table_list WHERE type = 'virtual' LIMIT 1";
const CREATE_EXPORT_CONTEXT = `
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = process.argv[1];
  const root = process.argv[2];
  fs.mkdirSync(dir, { recursive: false, mode: 0o700 });
  fs.mkdirSync(path.join(dir, '.wrangler'), { mode: 0o700 });
  fs.copyFileSync('/workspace/project/wrangler.jsonc', path.join(dir, 'wrangler.jsonc'));
  fs.symlinkSync(root, path.join(dir, '.wrangler', 'state'), 'dir');
`;
const INSPECT_SQL = `
  const fs = require('node:fs');
  const crypto = require('node:crypto');
  const file = process.argv[1];
  const max = Number(process.argv[2]);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size < 1 || stat.size > max) throw Error('snapshot_size_invalid');
  const hash = crypto.createHash('sha256');
  const input = fs.createReadStream(file);
  input.on('data', chunk => hash.update(chunk));
  input.on('error', () => process.exit(1));
  input.on('end', () => process.stdout.write(JSON.stringify({ sizeBytes: stat.size, sha256: hash.digest('hex') })));
`;
const COMBINE_EXPORT = `
  const fs = require('node:fs');
  const { pipeline } = require('node:stream/promises');
  const { Readable } = require('node:stream');
  const { unstable_splitSqlQuery } = require('/workspace/project/node_modules/wrangler');
  const [schema, data, target, maximum] = process.argv.slice(1);
  const sizes = [schema, data].map(file => {
    const stat = fs.lstatSync(file);
    if (!stat.isFile()) throw Error('snapshot_export_file_invalid');
    return stat.size;
  });
  if (sizes[0] + sizes[1] + 1 > Number(maximum)) throw Error('snapshot_export_size_invalid');
  const statements = unstable_splitSqlQuery(fs.readFileSync(schema, 'utf8'));
  const late = statement => /^CREATE\\s+(?:TRIGGER|VIEW)\\b/i.test(statement);
  const early = statements.filter(statement => !late(statement)).join(';\\n') + ';\\n';
  const deferred = '\\n' + statements.filter(late).join(';\\n') + ';\\n';
  if (Buffer.byteLength(early) + sizes[1] + Buffer.byteLength(deferred) > Number(maximum)) throw Error('snapshot_export_size_invalid');
  (async () => {
    const output = fs.createWriteStream(target, { flags: 'wx', mode: 0o600 });
    try {
      await pipeline(Readable.from([early]), output, { end: false });
      await pipeline(fs.createReadStream(data), output, { end: false });
      await pipeline(Readable.from([deferred]), output);
    } catch (error) { output.destroy(); throw error; }
  })().catch(() => process.exit(1));
`;
const CLEANUP_CONTEXT = `
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = process.argv[1];
  if (path.dirname(dir) !== '/workspace/.vibeeasy/snapshot-transfer' ||
      !/^[0-9a-f-]{36}$/.test(path.basename(dir))) process.exit(1);
  fs.rmSync(dir, { recursive: true, force: true });
`;

function failure(
  code: "workspace.unavailable" | "workspace.outcome_unknown",
  phase: string,
): VibeEasyError {
  return new VibeEasyError(code, { cause: new Error(phase) });
}

/** Uses the Project Sandbox only through its RPC file stream; R2 stays in the Worker. */
export class SandboxDevelopmentDbSnapshotRuntime
  implements DevelopmentDbSnapshotRuntime
{
  constructor(
    private readonly sandboxForProject: (projectId: string) => SandboxIo,
    private readonly config: Pick<
      RuntimeConfig,
      "snapshots"
    > = DEFAULT_RUNTIME_CONFIG,
  ) {}

  private async context(
    sandbox: SandboxIo,
    deadline?: IOperationDeadline,
  ): Promise<string> {
    deadline?.ensureHeadroom();
    const dir = `${SNAPSHOT_TEMP_ROOT}/${crypto.randomUUID()}`;
    await sandbox.mkdir(SNAPSHOT_TEMP_ROOT, deadline?.deadlineMs);
    const result = await runCommand(
      sandbox,
      ["node", "-e", CREATE_EXPORT_CONTEXT, dir, LOCAL_D1_PERSIST_PATH],
      {
        cwd: PROJECT_DIR,
        timeoutMs:
          deadline?.remainingMs(
            this.config.snapshots.snapshotExportTimeoutMs,
          ) ?? this.config.snapshots.snapshotExportTimeoutMs,
        deadline,
        maxOutputBytes: 128,
      },
    );
    requireCommandCompletion(result);
    if (result.exit_code !== 0) {
      const error = failure("workspace.unavailable", "snapshot_context_failed");
      await this.cleanup(sandbox, dir, deadline, error);
      throw error;
    }
    return dir;
  }

  private async cleanup(
    sandbox: SandboxIo,
    dir: string,
    deadline?: IOperationDeadline,
    primaryError?: unknown,
  ): Promise<void> {
    // Cleanup is bounded by the original deadline and cannot erase uncertainty.
    try {
      const result = await runCommand(
        sandbox,
        ["node", "-e", CLEANUP_CONTEXT, dir],
        {
          cwd: PROJECT_DIR,
          timeoutMs: 5_000,
          deadline,
          maxOutputBytes: 128,
        },
      );
      requireCommandCompletion(result);
      if (result.exit_code !== 0)
        throw failure("workspace.unavailable", "snapshot_cleanup_failed");
    } catch (cleanupError) {
      if (!primaryError) throw cleanupError;
      if (
        cleanupError instanceof VibeEasyError &&
        cleanupError.code === "workspace.unavailable"
      )
        throw primaryError;
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new AggregateError(
          [primaryError, cleanupError],
          "snapshot_cleanup_outcome_unknown",
        ),
      });
    }
  }

  private async inspect(
    sandbox: SandboxIo,
    path: string,
    maxBytes: number,
    deadline?: IOperationDeadline,
  ) {
    deadline?.ensureHeadroom();
    const result = await runCommand(
      sandbox,
      ["node", "-e", INSPECT_SQL, path, String(maxBytes)],
      {
        cwd: PROJECT_DIR,
        timeoutMs:
          deadline?.remainingMs(
            this.config.snapshots.snapshotExportTimeoutMs,
          ) ?? this.config.snapshots.snapshotExportTimeoutMs,
        deadline,
        maxOutputBytes: 256,
      },
    );
    requireCommandCompletion(result);
    if (result.exit_code !== 0 || result.truncated)
      throw failure("workspace.unavailable", "snapshot_inspection_failed");
    const info: unknown = JSON.parse(result.stdout);
    if (
      typeof info !== "object" ||
      info === null ||
      !("sizeBytes" in info) ||
      !("sha256" in info) ||
      typeof info.sizeBytes !== "number" ||
      !Number.isSafeInteger(info.sizeBytes) ||
      info.sizeBytes < 1 ||
      info.sizeBytes > maxBytes ||
      typeof info.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(info.sha256)
    )
      throw failure("workspace.unavailable", "snapshot_inspection_invalid");
    return { sizeBytes: info.sizeBytes, sha256: info.sha256 };
  }

  async exportSql(
    projectId: string,
    maxBytes: number,
    deadline?: IOperationDeadline,
  ): Promise<SqlArtifact> {
    deadline?.ensureHeadroom();
    const sandbox = this.sandboxForProject(projectId);
    const fingerprint = await localD1Fingerprint(sandbox, deadline);
    if (!fingerprint)
      throw failure("workspace.unavailable", "local_d1_not_configured");
    const dir = await this.context(sandbox, deadline);
    const path = `${dir}/snapshot.sql`;
    try {
      deadline?.ensureHeadroom();
      const portability = await runCommand(
        sandbox,
        [
          "pnpm",
          "exec",
          "wrangler",
          "d1",
          "execute",
          "DB",
          "--local",
          `--config=${dir}/wrangler.jsonc`,
          "--json",
          `--command=${VIRTUAL_TABLE_QUERY}`,
        ],
        {
          cwd: PROJECT_DIR,
          env: { CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
          timeoutMs:
            deadline?.remainingMs(
              this.config.snapshots.snapshotExportTimeoutMs,
            ) ?? this.config.snapshots.snapshotExportTimeoutMs,
          deadline,
          maxOutputBytes: 1024,
        },
      );
      requireCommandCompletion(portability);
      if (portability.exit_code !== 0 || portability.truncated)
        throw failure(
          "workspace.unavailable",
          "snapshot_portability_check_failed",
        );
      let rows: unknown;
      try {
        rows = JSON.parse(portability.stdout);
      } catch {
        throw failure(
          "workspace.unavailable",
          "snapshot_portability_check_invalid",
        );
      }
      if (
        !Array.isArray(rows) ||
        rows.length !== 1 ||
        !Array.isArray(rows[0]?.results) ||
        rows[0].results.length > 1
      )
        throw failure(
          "workspace.unavailable",
          "snapshot_portability_check_invalid",
        );
      if (rows[0].results.length === 1) {
        if (rows[0].results[0]?.unsupported !== 1)
          throw failure(
            "workspace.unavailable",
            "snapshot_portability_check_invalid",
          );
        throw new VibeEasyError("workspace.snapshot_unsupported", {
          cause: new Error("snapshot_virtual_tables_unsupported"),
        });
      }
      deadline?.ensureHeadroom();
      // Preserve provider data SQL; create every table before data insertion.
      // The checkpoint holds writer quiescence across both export commands.
      for (const [flag, name] of [
        ["--no-data", "schema.sql"],
        ["--no-schema", "data.sql"],
      ] as const) {
        const result = await runCommand(
          sandbox,
          [
            "pnpm",
            "exec",
            "wrangler",
            "d1",
            "export",
            "DB",
            "--local",
            `--config=${dir}/wrangler.jsonc`,
            flag,
            `--output=${dir}/${name}`,
          ],
          {
            cwd: PROJECT_DIR,
            env: { CI: "true", CLOUDFLARE_SEND_METRICS: "false" },
            timeoutMs:
              deadline?.remainingMs(
                this.config.snapshots.snapshotExportTimeoutMs,
              ) ?? this.config.snapshots.snapshotExportTimeoutMs,
            deadline,
            maxOutputBytes: 256,
          },
        );
        requireCommandCompletion(result);
        if (result.exit_code !== 0)
          throw failure("workspace.unavailable", "snapshot_export_failed");
      }
      const combined = await runCommand(
        sandbox,
        [
          "node",
          "-e",
          COMBINE_EXPORT,
          `${dir}/schema.sql`,
          `${dir}/data.sql`,
          path,
          String(maxBytes),
        ],
        {
          cwd: PROJECT_DIR,
          deadline,
          timeoutMs:
            deadline?.remainingMs(
              this.config.snapshots.snapshotExportTimeoutMs,
            ) ?? this.config.snapshots.snapshotExportTimeoutMs,
          maxOutputBytes: 128,
        },
      );
      requireCommandCompletion(combined);
      if (combined.exit_code !== 0)
        throw failure(
          "workspace.unavailable",
          "snapshot_export_combine_failed",
        );
      const expected = await this.inspect(sandbox, path, maxBytes, deadline);
      deadline?.ensureHeadroom();
      const file = await sandbox.readArtifact(
        path,
        maxBytes,
        deadline?.deadlineMs ??
          Date.now() + this.config.snapshots.snapshotTransferTimeoutMs,
      );
      return {
        ...expected,
        stream: file,
        cleanup: () => this.cleanup(sandbox, dir, deadline),
      };
    } catch (error) {
      // Preserve intermediate evidence while a command may still be using it.
      if (
        !(
          error instanceof VibeEasyError &&
          (error.code === "workspace.outcome_unknown" ||
            error.code === "execution.outcome_unknown")
        )
      )
        await this.cleanup(sandbox, dir, deadline, error);
      if (error instanceof VibeEasyError) throw error;
      throw failure("workspace.unavailable", "snapshot_export_runtime_failed");
    }
  }

  async stageVerifiedSql(
    projectId: string,
    stream: ReadableStream<Uint8Array>,
    sizeBytes: number,
    sha256: string,
    maxBytes: number,
    deadline?: IOperationDeadline,
  ) {
    if (sizeBytes < 1 || sizeBytes > maxBytes)
      throw failure("workspace.unavailable", "snapshot_restore_size_invalid");
    const sandbox = this.sandboxForProject(projectId);
    const dir = await this.context(sandbox, deadline);
    const path = `${dir}/restore.sql`;
    const bounded = boundedSnapshotStream(
      stream,
      sizeBytes,
      maxBytes,
      deadline?.remainingMs(this.config.snapshots.snapshotTransferTimeoutMs) ??
        this.config.snapshots.snapshotTransferTimeoutMs,
    );
    try {
      await sandbox.writeArtifact(
        path,
        bounded.stream,
        sizeBytes,
        maxBytes,
        deadline?.deadlineMs ??
          Date.now() + this.config.snapshots.snapshotTransferTimeoutMs,
      );
      const actual = await this.inspect(sandbox, path, maxBytes, deadline);
      if (actual.sizeBytes !== sizeBytes || actual.sha256 !== sha256)
        throw failure(
          "workspace.unavailable",
          "snapshot_restore_integrity_mismatch",
        );
      return { path, cleanup: () => this.cleanup(sandbox, dir, deadline) };
    } catch (error) {
      // Preserve intermediate evidence while a command may still be using it.
      if (
        !(
          error instanceof VibeEasyError &&
          (error.code === "workspace.outcome_unknown" ||
            error.code === "execution.outcome_unknown")
        )
      )
        await this.cleanup(sandbox, dir, deadline, error);
      if (error instanceof VibeEasyError) throw error;
      throw failure("workspace.unavailable", "snapshot_restore_runtime_failed");
    } finally {
      bounded.dispose();
    }
  }
}
