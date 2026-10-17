import { DurableObject } from "cloudflare:workers";
import { DirectoryBackup } from "@cloudflare/sandbox";
import { PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { formatDeploymentId } from "@vibeeasy/contracts";
import {
  MIGRATION_LIMITS,
  migrationBundle,
} from "../deployments/migration-bundle.js";
import { migrationFailure } from "../deployments/migration-errors.js";
import type { ProductionMigrationExecutor } from "../deployments/production-migrations.js";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { SourceBackupRecordSchema } from "../development-source-backups/record.js";
import { type Env, getRuntimeConfig } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import { OperationDeadline } from "./deadlines.js";
import {
  MIGRATION_DIAGNOSTIC_BYTES,
  migrationDiagnostic,
} from "./migration-diagnostic.js";
import { captureNativeOrigin } from "./native-error.js";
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
    let failure: unknown;
    let failed = false;
    try {
      value = await action();
    } catch (error) {
      failed = true;
      failure =
        error instanceof VibeEasyError
          ? error
          : migrationFailure("migration_runner_unknown", error);
    }
    try {
      await waitForNative(
        this.container.destroy(),
        AbortSignal.timeout(Math.max(1, deadlineMs - Date.now())),
      );
    } catch (error) {
      this.uncertain = true;
      const cleanup = enrichError(error, { phase: "migration.cleanup" });
      failure = migrationFailure(
        "migration_cleanup_unknown",
        failed
          ? new AggregateError(
              [failure, cleanup],
              "Migration failed and native cleanup is unknown",
              { cause: failure },
            )
          : cleanup,
      );
      failed = true;
    }
    this.busy = false;
    if (failed) {
      const name = this.ctx.id.name?.split(":")[0];
      // Test/unnamed runners may have no deployment correlation.
      throw captureNativeOrigin(
        failure,
        this.env,
        {
          deployment_id: name ? formatDeploymentId(name) : "unknown",
        },
        "production_migrations",
      );
    }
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
      [
        "node",
        "--disable-warning=ExperimentalWarning",
        "/opt/vibeeasy-migrations/runner.mts",
      ],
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
        stderr: "pipe",
      },
    );
    const observations = Promise.allSettled([
      boundedBytes(process.stdout, MIGRATION_LIMITS.totalBytes * 2, signal),
      waitForNative(process.exitCode, signal),
      boundedBytes(process.stderr, MIGRATION_DIAGNOSTIC_BYTES, signal),
    ] as const);
    let inputFailure: unknown;
    let inputFailed = false;
    try {
      if (!process.stdin) throw migrationFailure("migration_input_missing");
      const writer = process.stdin.getWriter();
      try {
        await waitForNative(
          writer.write(new TextEncoder().encode(JSON.stringify(input))),
          signal,
        );
        await waitForNative(writer.close(), signal);
      } finally {
        writer.releaseLock();
      }
    } catch (error) {
      inputFailed = true;
      inputFailure = enrichError(error, { phase: "migration.input" });
    }
    const [output, exit, diagnostic] = await observations;
    const failures: unknown[] = inputFailed ? [inputFailure] : [];
    for (const [result, phase] of [
      [output, "output_read"],
      [exit, "exit"],
      [diagnostic, "diagnostic_read"],
    ] as const)
      if (result.status === "rejected")
        failures.push(
          enrichError(result.reason, { phase: `migration.${phase}` }),
        );
    if (exit.status === "fulfilled" && exit.value !== 0) {
      let cause: unknown;
      try {
        if (diagnostic.status !== "fulfilled")
          throw new Error("Migration diagnostic frame could not be read");
        cause = migrationDiagnostic(diagnostic.value);
      } catch (error) {
        cause = enrichError(error, { phase: "migration.diagnostic_parse" });
      }
      failures.unshift(
        Object.assign(
          new Error("Migration runner exited unsuccessfully", { cause }),
          { exit_code: exit.value, phase: "migration.process" },
        ),
      );
    }
    if (failures.length) {
      // No stale continuation may use this instance after uncertain supervision.
      this.uncertain = true;
      throw migrationFailure(
        "migration_runner_unknown",
        failures.length === 1
          ? failures[0]
          : new AggregateError(
              failures,
              "Migration process observations failed",
              { cause: failures[0] },
            ),
      );
    }
    if (output.status !== "fulfilled")
      throw migrationFailure("migration_output_missing");
    try {
      return JSON.parse(
        new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          output.value,
        ),
      );
    } catch {
      this.uncertain = true;
      throw migrationFailure(
        "migration_runner_unknown",
        Object.assign(new Error("Migration result JSON is malformed"), {
          phase: "migration.output_parse",
        }),
      );
    }
  }

  private async start(deadlineMs: number) {
    if (deadlineMs <= Date.now()) throw migrationFailure("migration_deadline");
    if (!this.container.running)
      this.container.start({
        image: this.container.images.migration,
        instance: "standard-2",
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
        signal: AbortSignal.timeout(Math.max(1, deadlineMs - Date.now())),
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
