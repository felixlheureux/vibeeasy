import { DurableObject } from "cloudflare:workers";
import { DirectoryBackup } from "@cloudflare/sandbox";
import { PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import {
  MIGRATION_LIMITS,
  migrationBundle,
} from "../deployments/migration-bundle.js";
import { migrationFailure } from "../deployments/migration-errors.js";
import type { ProductionMigrationExecutor } from "../deployments/production-migrations.js";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { SourceBackupRecordSchema } from "../development-source-backups/record.js";
import { type Env, getRuntimeConfig } from "../env.js";
import { OperationDeadline } from "./deadlines.js";
import { execNative, waitForNative } from "./native-exec.js";
import { boundedBytes } from "./native-io.js";
import { SourceBackupStore } from "./source-backup-store.js";
import { SOURCE_BACKUP_STORAGE } from "./source-backups.js";

/** Private deployment-scoped compute; never hosts builds, customer code or IDE commands. */
export class ProductionMigrationRunner extends DurableObject<Env> {
  private busy = false;
  private uncertain = false;
  private get container(): Container {
    if (!this.ctx.container)
      throw migrationFailure("migration_compute_missing");
    return this.ctx.container;
  }

  private async exclusive<T>(
    deadlineMs: number,
    action: () => Promise<T>,
  ): Promise<T> {
    if (this.busy || this.uncertain)
      throw migrationFailure("migration_runner_busy_or_unknown");
    this.busy = true;
    let value!: T;
    let failure: ReturnType<typeof migrationFailure> | undefined;
    try {
      value = await action();
    } catch {
      failure = migrationFailure("migration_runner_unknown");
    }
    try {
      await waitForNative(
        this.container.destroy(),
        AbortSignal.timeout(Math.max(1, deadlineMs - Date.now())),
      );
    } catch {
      this.uncertain = true;
      failure ??= migrationFailure("migration_cleanup_unknown");
    }
    this.busy = false;
    if (failure) throw failure;
    return value;
  }

  private async command(
    input: object,
    deadlineMs: number,
    credentials = false,
  ): Promise<unknown> {
    const signal = AbortSignal.timeout(Math.max(1, deadlineMs - Date.now()));
    if (
      credentials &&
      (!this.env.PRODUCTION_D1_API_TOKEN || !this.env.CLOUDFLARE_ACCOUNT_ID)
    )
      throw migrationFailure("configuration");
    const process = await execNative(
      this.container,
      ["node", "/opt/vibeeasy-migrations/runner.mjs"],
      {
        cwd: "/opt/vibeeasy-migrations",
        env: {
          ...PROJECT_SANDBOX_POLICY.startupEnv,
          ...(credentials
            ? {
                CLOUDFLARE_ACCOUNT_ID: this.env.CLOUDFLARE_ACCOUNT_ID,
                CLOUDFLARE_API_TOKEN: this.env.PRODUCTION_D1_API_TOKEN ?? "",
              }
            : {}),
        },
        signal,
        stdin: "pipe",
        stderr: "ignore",
      },
    );
    try {
      if (!process.stdin) throw migrationFailure("migration_input_missing");
      const writer = process.stdin.getWriter();
      await writer.write(new TextEncoder().encode(JSON.stringify(input)));
      await writer.close();
      const [output, exit] = await Promise.all([
        boundedBytes(process.stdout, MIGRATION_LIMITS.totalBytes * 2, signal),
        waitForNative(process.exitCode, signal),
      ]);
      if (exit !== 0) throw migrationFailure("migration_runner_rejected");
      return JSON.parse(new TextDecoder().decode(output));
    } catch {
      // No stale continuation may use this instance after uncertain supervision.
      this.uncertain = true;
      throw migrationFailure("migration_runner_unknown");
    }
  }

  private async start(deadlineMs: number) {
    if (deadlineMs <= Date.now()) throw migrationFailure("migration_deadline");
    if (!this.container.running)
      this.container.start({
        image: this.container.images.migration,
        instance: "standard-1",
        enableInternet: true,
        env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
      });
    await this.container.setInactivityTimeout(
      getRuntimeConfig(this.env).operations.defaultOperationTimeoutMs,
    );
  }

  async read(
    input: SourceBackupRecord,
    sha: string,
    deadlineMs: number,
  ): Promise<unknown> {
    return this.exclusive(deadlineMs, async () => {
      const record = SourceBackupRecordSchema.parse(input);
      const deadline = OperationDeadline.fromDeadline(
        deadlineMs,
        getRuntimeConfig(this.env).operations,
      );
      if (
        !(await new SourceBackupStore(
          this.env.DEVELOPMENT_SOURCE_BACKUPS,
        ).verify(record, deadline))
      )
        throw migrationFailure("migration_backup_integrity");
      await this.start(deadlineMs);
      const backups = new DirectoryBackup(
        this.container,
        this.ctx.exports.DirectoryBackupGateway,
        SOURCE_BACKUP_STORAGE,
      );
      // No customer process has ever run; restore atomically verifies archive bytes.
      await backups.restore(record, {
        signal: AbortSignal.timeout(deadline.remainingMs()),
      });
      return this.command(
        { action: "read", sha, deadlineMs, limits: MIGRATION_LIMITS },
        deadlineMs,
      );
    });
  }

  async inspect(providerId: string, deadlineMs: number): Promise<string[]> {
    return this.exclusive(deadlineMs, async () => {
      await this.start(deadlineMs);
      const result = await this.command(
        {
          action: "ledger",
          databaseId: providerId,
          limit: MIGRATION_LIMITS.count,
          deadlineMs,
        },
        deadlineMs,
        true,
      );
      if (
        !Array.isArray(result) ||
        result.some((value) => typeof value !== "string")
      )
        throw migrationFailure("migration_ledger_invalid");
      return result;
    });
  }

  async apply(
    providerId: string,
    files: unknown,
    deadlineMs: number,
  ): ReturnType<ProductionMigrationExecutor["apply"]> {
    return this.exclusive(deadlineMs, async () => {
      const bundle = migrationBundle(files);
      // Durable compute receipt survives an RPC/DO restart. No repeat execution.
      const receipt = await this.ctx.storage.get<{
        providerId: string;
        manifestSha256: string;
      }>("apply-started");
      if (receipt !== undefined) {
        if (
          receipt.providerId !== providerId ||
          receipt.manifestSha256 !== bundle.sha256
        )
          throw migrationFailure("migration_admission_identity_drift");
        return "already_admitted";
      }
      await this.ctx.storage.put("apply-started", {
        providerId,
        manifestSha256: bundle.sha256,
      });
      // Container side effects must follow disk durability, not a buffered write.
      await this.ctx.storage.sync();
      await this.start(deadlineMs);
      await this.command(
        {
          action: "apply",
          databaseId: providerId,
          files: bundle.files,
          deadlineMs,
        },
        deadlineMs,
        true,
      );
      return "applied";
    });
  }

  /** Storage-only observation; no compute, SQL or new durable admission. */
  async admission(
    providerId: string,
    manifestSha256: string,
    deadlineMs: number,
  ): Promise<"admitted" | "not_admitted"> {
    if (deadlineMs <= Date.now()) throw migrationFailure("migration_deadline");
    const receipt = await this.ctx.storage.get<{
      providerId: string;
      manifestSha256: string;
    }>("apply-started");
    if (receipt === undefined) {
      // Absence during an unsettled continuation cannot authorize phase replay.
      if (this.busy || this.uncertain)
        throw migrationFailure("migration_runner_busy_or_unknown");
      return "not_admitted";
    }
    if (
      receipt.providerId !== providerId ||
      receipt.manifestSha256 !== manifestSha256
    )
      throw migrationFailure("migration_admission_identity_drift");
    return "admitted";
  }
}
