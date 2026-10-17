import { DurableObject } from "cloudflare:workers";
import { DirectoryBackup } from "@cloudflare/sandbox";
import { PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { formatDeploymentId } from "@vibeeasy/contracts";
import {
  artifactFingerprint,
  artifactKey,
  type BuildArtifact,
  type BuildProvenance,
  buildFailure,
  buildPayload,
  digest,
  verifyArtifact,
} from "../deployments/build-artifact.js";
import {
  MIGRATION_LIMITS,
  migrationBundle,
} from "../deployments/migration-bundle.js";
import { DeploymentPhaseFailure } from "../deployments/phase-failure.js";
import {
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../development-source-backups/record.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { enrichError, getDiagnosticContext } from "../errors.js";
import {
  BUILD_DIAGNOSTIC_FRAME_BYTES,
  logBuildFailure,
  parseBuildDiagnostic,
} from "./build-diagnostic.js";
import { OperationDeadline } from "./deadlines.js";
import { captureNativeOrigin } from "./native-error.js";
import { execNative, waitForNative } from "./native-exec.js";
import { boundedBytes, GROUP_CLEANUP_MS } from "./native-io.js";
import { SourceBackupStore } from "./source-backup-store.js";
import { SOURCE_BACKUP_STORAGE } from "./source-backups.js";

type Receipt = {
  identity: BuildProvenance;
  databaseRequired?: boolean;
  status: "running" | "settled";
  artifact?: BuildArtifact;
};
/** Only this deployment's compute/artifact is reachable. Customer code has no bindings. */
export class DeploymentBuildRunner extends DurableObject<Env> {
  private busy = false;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  protected offline = false;
  private get container(): Container {
    if (!this.ctx.container) throw buildFailure("build_compute_missing");
    return this.ctx.container;
  }
  private signal(deadlineMs: number) {
    if (deadlineMs <= Date.now()) throw buildFailure("build_deadline");
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new Error("build_deadline")),
      deadlineMs - Date.now(),
    );
    this.timers.add(timer);
    return controller.signal;
  }
  private releaseTimers() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
  private async destroy(deadlineMs: number) {
    await waitForNative(this.container.destroy(), this.signal(deadlineMs));
  }
  private report(error: unknown, identity: BuildProvenance, phase: string) {
    const copy = captureNativeOrigin(
      enrichError(error, {
        phase: getDiagnosticContext(error)?.phase ?? phase,
      }),
      this.env,
      { deployment_id: formatDeploymentId(identity.deploymentId) },
      phase,
    );
    // This selected classification is separate from the diagnostic graph.
    if (error instanceof DeploymentPhaseFailure)
      Object.assign(copy, { outcome: error.outcome });
    return copy;
  }
  private readDiagnostic(
    stream: ReadableStream<Uint8Array> | null,
    deadlineMs: number,
  ) {
    return boundedBytes(
      stream,
      BUILD_DIAGNOSTIC_FRAME_BYTES,
      this.signal(deadlineMs),
    );
  }
  private async stored(
    artifact: BuildArtifact,
    identity: BuildProvenance,
    deadlineMs: number,
  ): Promise<boolean> {
    verifyArtifact(artifact, identity);
    if (
      artifact.sizeBytes >
      getQuotaPolicy(this.env).deployments.maxBuildArtifactBytes * 2
    )
      throw buildFailure("build_storage_bounds");
    const object = await waitForNative(
      this.env.DEPLOYMENT_ARTIFACTS.get(artifact.objectKey),
      this.signal(deadlineMs),
    );
    if (!object) return false;
    if (object.size !== artifact.sizeBytes) {
      await object.body.cancel();
      throw buildFailure("build_storage_drift");
    }
    const bytes = await boundedBytes(
      object.body,
      artifact.sizeBytes,
      this.signal(deadlineMs),
    );
    if (digest(bytes) !== artifact.payloadSha256)
      throw buildFailure("build_storage_drift");
    buildPayload(
      JSON.parse(new TextDecoder().decode(bytes)),
      getQuotaPolicy(this.env).deployments,
    );
    return true;
  }
  private async storeArtifact(
    artifact: BuildArtifact,
    payload: Uint8Array,
    deadlineMs: number,
  ) {
    await waitForNative(
      this.env.DEPLOYMENT_ARTIFACTS.put(artifact.objectKey, payload, {
        onlyIf: { etagDoesNotMatch: "*" },
      }),
      this.signal(deadlineMs),
    );
    if (!(await this.stored(artifact, artifact, deadlineMs)))
      throw buildFailure("build_storage_unknown", "unknown");
  }
  async inspect(
    identity: BuildProvenance,
    deadlineMs: number,
  ): Promise<
    | { status: "ready"; artifact: BuildArtifact }
    | { status: "retry_safe" | "unknown"; failure?: Error }
  > {
    if (this.busy) return { status: "unknown" };
    this.busy = true;
    try {
      const receipt = await this.ctx.storage.get<Receipt>("build");
      if (!receipt) return { status: "retry_safe" };
      if (JSON.stringify(receipt.identity) !== JSON.stringify(identity))
        throw buildFailure("build_identity_drift");
      await this.destroy(deadlineMs);
      if (receipt.artifact) {
        if (!(await this.stored(receipt.artifact, identity, deadlineMs)))
          return { status: "unknown" };
        await this.ctx.storage.put("build", { ...receipt, status: "settled" });
        await this.ctx.storage.sync();
        return { status: "ready", artifact: receipt.artifact };
      }
      await this.ctx.storage.put("build", { ...receipt, status: "settled" });
      await this.ctx.storage.sync();
      return { status: "retry_safe" };
    } catch (error) {
      return {
        status: "unknown",
        failure: this.report(
          new DeploymentPhaseFailure(
            "unknown",
            error ??
              new AggregateError(
                [error],
                "build inspection threw no exception",
              ),
          ),
          identity,
          "build.inspection",
        ),
      };
    } finally {
      this.releaseTimers();
      this.busy = false;
    }
  }
  async build(
    identity: BuildProvenance,
    input: SourceBackupRecord,
    deadlineMs: number,
    databaseRequired = true,
  ): Promise<BuildArtifact> {
    if (this.busy) throw buildFailure("build_busy", "unknown");
    this.busy = true;
    let receipt: Receipt = { identity, databaseRequired, status: "running" };
    let artifact: BuildArtifact | undefined;
    let failure: unknown;
    let failed = false;
    let admitted = false;
    let stage = "source";
    let diagnostic: ReturnType<typeof parseBuildDiagnostic>;
    let exitCode: number | undefined;
    let diagnosticStatus: "not_read" | "read_failed" | "invalid" | "available" =
      "not_read";
    const workDeadlineMs = deadlineMs - GROUP_CLEANUP_MS;
    try {
      const prior = await this.ctx.storage.get<Receipt>("build");
      if (prior) {
        if (
          JSON.stringify(prior.identity) !== JSON.stringify(identity) ||
          (prior.databaseRequired ?? true) !== databaseRequired
        )
          throw buildFailure("build_identity_drift");
        if (
          prior.artifact &&
          prior.status === "settled" &&
          (await this.stored(prior.artifact, identity, deadlineMs))
        ) {
          this.releaseTimers();
          this.busy = false;
          return prior.artifact;
        }
        if (prior.status !== "settled" || prior.artifact)
          throw buildFailure("build_inspection_required", "unknown");
      }
      admitted = true;
      // Durable admission precedes restore/process/storage work, including after eviction.
      await this.ctx.storage.put("build", receipt);
      await this.ctx.storage.sync();
      const record = SourceBackupRecordSchema.parse(input);
      if (identity.backupSha256 !== record.sha256)
        throw buildFailure("build_source_drift");
      const deadline = OperationDeadline.fromDeadline(
        workDeadlineMs,
        getRuntimeConfig(this.env).operations,
      );
      if (
        !(await new SourceBackupStore(
          this.env.DEVELOPMENT_SOURCE_BACKUPS,
        ).verify(record, deadline))
      )
        throw buildFailure("build_backup_integrity");
      // Destroy before every admitted attempt. No live Project compute is used.
      await this.destroy(deadlineMs);
      stage = "restore";
      this.container.start({
        image: this.container.images.build,
        instance: "standard-2",
        enableInternet: !this.offline,
        env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
      });
      await this.container.setInactivityTimeout(
        getRuntimeConfig(this.env).deployments.deploymentTimeoutMs,
      );
      await new DirectoryBackup(
        this.container,
        this.ctx.exports.DirectoryBackupGateway,
        SOURCE_BACKUP_STORAGE,
      ).restore(record, { signal: this.signal(workDeadlineMs) });
      const quota = getQuotaPolicy(this.env);
      stage = "runner";
      const process = await execNative(
        this.container,
        ["node", "/opt/build-tooling/runner.mts"],
        {
          cwd: "/opt/build-tooling",
          env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
          stdin: "pipe",
          stderr: "pipe",
          signal: this.signal(workDeadlineMs),
        },
      );
      if (!process.stdin) throw buildFailure("build_input_missing");
      const writer = process.stdin.getWriter();
      await writer.write(
        new TextEncoder().encode(
          JSON.stringify({
            sha: identity.gitCommitSha,
            publicUrl: identity.publicUrl,
            deadlineMs: workDeadlineMs,
            limits: quota.deployments,
            migrationLimits: MIGRATION_LIMITS,
            databaseRequired,
            maxOutputBytes: quota.workspace.maxOutputBytes,
            offline: this.offline,
          }),
        ),
      );
      await writer.close();
      // Base64 expansion plus bounded migration SQL/JSON; never collect unlimited output.
      const [output, exit, diagnosticRead] = await Promise.allSettled([
        boundedBytes(
          process.stdout,
          quota.deployments.maxBuildArtifactBytes * 2 +
            MIGRATION_LIMITS.totalBytes * 2,
          this.signal(workDeadlineMs),
        ),
        waitForNative(process.exitCode, this.signal(workDeadlineMs)),
        this.readDiagnostic(process.stderr, workDeadlineMs),
      ]);
      const diagnosticBytes =
        diagnosticRead.status === "fulfilled"
          ? diagnosticRead.value
          : undefined;
      if (exit.status === "fulfilled") exitCode = exit.value;
      diagnostic = parseBuildDiagnostic(diagnosticBytes);
      diagnosticStatus =
        diagnosticRead.status === "rejected"
          ? "read_failed"
          : diagnostic
            ? "available"
            : "invalid";
      const observations: unknown[] = [];
      if (output.status === "rejected")
        observations.push(
          enrichError(output.reason, { phase: "build.stdout" }),
        );
      if (exit.status === "rejected")
        observations.push(enrichError(exit.reason, { phase: "build.exit" }));
      if (diagnosticRead.status === "rejected")
        observations.push(
          enrichError(diagnosticRead.reason, { phase: "build.stderr" }),
        );
      let commandFailure: unknown;
      if (exit.status === "fulfilled" && exit.value !== 0) {
        const reason =
          diagnostic?.category ??
          new TextDecoder().decode(diagnosticBytes?.subarray(0, 128));
        commandFailure = Object.assign(
          buildFailure(
            /^build_(source|materialize|install|compile|collect)_rejected$/.test(
              reason,
            )
              ? reason
              : "build_command_rejected",
          ),
          { exit_code: exit.value },
        );
      }
      // Tail-read failure alone does not invalidate an otherwise successful build.
      if (
        commandFailure ||
        output.status === "rejected" ||
        exit.status === "rejected"
      ) {
        if (commandFailure) observations.unshift(commandFailure);
        const evidence =
          observations.length === 1
            ? observations[0]
            : new AggregateError(
                observations,
                "build execution and observation failed",
                {
                  cause: commandFailure ?? observations[0],
                },
              );
        throw commandFailure && observations.length > 1
          ? new DeploymentPhaseFailure("never", evidence)
          : evidence;
      }
      if (output.status !== "fulfilled")
        throw buildFailure("build_output_missing");
      const result = JSON.parse(new TextDecoder().decode(output.value));
      stage = "artifact";
      const bundle = migrationBundle(result.migrations);
      const payload = new TextEncoder().encode(
        JSON.stringify(buildPayload(result.payload, quota.deployments)),
      );
      const content = {
        version: 1 as const,
        ...identity,
        payloadSha256: digest(payload),
        sizeBytes: payload.byteLength,
        migrationManifest: bundle.manifest,
        migrationManifestSha256: bundle.sha256,
      };
      artifact = {
        ...content,
        objectKey: artifactKey(identity.deploymentId),
        fingerprint: artifactFingerprint(content),
      };
      // Persist upload intent before R2; a lost response can only inspect this exact object.
      receipt = { ...receipt, artifact };
      await this.ctx.storage.put("build", receipt);
      await this.ctx.storage.sync();
      await this.storeArtifact(artifact, payload, workDeadlineMs);
    } catch (error) {
      failed = true;
      failure = enrichError(error, { phase: `build.${stage}` });
    }
    if (!admitted) {
      this.releaseTimers();
      this.busy = false;
      throw this.report(failure, identity, `build.${stage}`);
    }
    try {
      await this.destroy(deadlineMs);
      if (!failed || !receipt.artifact) {
        await this.ctx.storage.put("build", { ...receipt, status: "settled" });
        await this.ctx.storage.sync();
      }
    } catch (error) {
      const cleanup = enrichError(error, { phase: "build.cleanup" });
      failure = enrichError(
        new DeploymentPhaseFailure(
          "unknown",
          !failed
            ? (cleanup ??
                new AggregateError(
                  [cleanup],
                  "build cleanup threw no exception",
                ))
            : new AggregateError(
                [failure, cleanup],
                "build failed and cleanup is unknown",
                {
                  cause: failure,
                },
              ),
        ),
        { phase: "build.cleanup" },
      );
      failed = true;
    } finally {
      this.releaseTimers();
      this.busy = false;
    }
    if (failed) {
      logBuildFailure(
        identity.deploymentId,
        stage,
        diagnostic,
        diagnosticStatus,
        exitCode,
      );
      throw this.report(failure, identity, `build.${stage}`);
    }
    if (!artifact) throw buildFailure("build_artifact_missing", "unknown");
    return artifact;
  }
}
