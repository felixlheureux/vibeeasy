import { DurableObject } from "cloudflare:workers";
import {
  DirectoryBackup,
  SandboxBackupError,
  SandboxFileError,
} from "@cloudflare/sandbox";
import {
  DEFAULT_QUOTA_POLICY,
  PROJECT_SANDBOX_POLICY,
  sandboxInactivityTimeoutMs,
} from "@vibeeasy/config";
import {
  MAX_FILE_BYTES,
  VerificationImagePathSchema,
  WORKSPACE_IMAGE_LIMITS,
} from "@vibeeasy/contracts";
import { z } from "zod";
import { boundedSnapshotStream } from "../development-db-snapshots/stream.js";
import type { SourceManifest } from "../development-source/manifest.js";
import {
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../development-source-backups/record.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { enrichError, getDiagnosticContext, VibeEasyError } from "../errors.js";
import { requestTelemetry } from "../observability.js";
import { OperationDeadline } from "./deadlines.js";
import { LocalGitSource } from "./local-git.js";
import {
  type NativeAdmission,
  nativeAdmissions,
  settleNativeWork,
  trackNativeWork,
} from "./native-admission.js";
import { captureNativeOrigin, receiveNativeFailure } from "./native-error.js";
import { execNative, waitForNative } from "./native-exec.js";
import {
  atomicNativeWrite,
  internalPath,
  missingFile,
  nativeFiles,
  pinnedSource,
  readNativeFile,
} from "./native-files.js";
import { retainNativeResponse } from "./native-http-response.js";
import {
  boundedBytes,
  type CommandCursor,
  type CommandInput,
  type CommandInspection,
  type CommandReply,
  DEV_SERVER_PORT,
  decodeBytes,
  executionEnvironment,
  fromBase64,
  GROUP_CLEANUP_MS,
  type IdleRetirementOutcome,
  type ManagedRole,
  NATIVE_OPERATIONS,
  type NativeOperation,
  type NativeOperationResult,
  PROJECT_DIR,
  type RoleLogs,
  type RoleRecord,
  SEMANTIC_PORT,
  TEMPLATE_STAGING_DIR,
  VERIFICATION_DIR,
  validateCommand,
} from "./native-io.js";
import {
  commandInspection,
  commandReply,
  roleRecord,
  supervisedJson,
  withNativeDeadline,
} from "./native-process.js";
import { runCommand as runLocalCommand } from "./processes.js";
import {
  SOURCE_BACKUP_EXCLUSIONS,
  SOURCE_BACKUP_STORAGE,
  SourceBackupReceipts,
  SourceCaptureRejected,
} from "./source-backups.js";
import {
  captureSourceFiles,
  inspectSourceCapture,
  inspectSourceCaptureIfPresent,
  openCapturedFile,
  releaseSourceCapture,
  type StagedSourceCapture,
} from "./source-capture.js";
import {
  type CheckpointCoverage,
  type ContinuityPosition,
  continuityUnknown,
  SourceContinuity,
} from "./source-continuity.js";
import {
  WorkspaceAdmission,
  type WorkspaceCommandIntent,
} from "./workspace-admission.js";

export type ComputeDestruction = {
  purpose:
    | "owned_test_reset"
    | "cleanup"
    | "operator_retirement"
    | "idle_retirement";
  correlationId: string;
};
type ComputeDestructionReceipt = ComputeDestruction & {
  requestedAtMs: number;
  continuity?: "verified_retirement" | "potentially_lost";
  /** Omitted legacy evidence remains unknown; later retirement cannot erase risk. */
  continuityRisk?: boolean;
};

type WorkHold = { token: string; deadlineMs: number };
type NativeCommandIntent = WorkspaceCommandIntent;
const WORK_KEY = "active-work";
const DESTRUCTION_KEY = "last-destruction";
const IDLE_RETIREMENT_KEY = "idle-retirement";
type IdleRetirementReceipt = {
  intentId: string;
  status: "requested" | "retired";
};
const CORRELATION_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Native objects never cross RPC. Only VibeEasy-owned operations are exposed. */
export class ProjectSandbox extends DurableObject<Env> {
  private setup: Promise<void> | null = null;
  private initialized = false;
  private generation = 0;
  private destroying = false;
  private nativeRequests = 0;
  private physicalActivity = 0;
  private nativeCalls = 0;
  private waitingCommandInspections = 0;
  private retirementUncertain = false;
  private sourceBackupsValue: DirectoryBackup | null = null;
  private readonly sourceBackupReceipts: SourceBackupReceipts;
  private readonly sourceContinuity: SourceContinuity;
  private readonly workspaceAdmission: WorkspaceAdmission;
  private readonly settledSourceFailures = new WeakSet<object>();
  private readonly unknownSourceHelpers = new WeakSet<NativeAdmission>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sourceBackupReceipts = new SourceBackupReceipts(ctx.storage);
    this.sourceContinuity = new SourceContinuity(ctx.storage);
    this.workspaceAdmission = new WorkspaceAdmission(ctx.storage);
    // A waiting monitor disables native inactivity shutdown. Reinitialization
    // changes runtime policy, never prepared Project files.
    if (ctx.container)
      void ctx.blockConcurrencyWhile(async () => {
        const receipt =
          await ctx.storage.get<IdleRetirementReceipt>(IDLE_RETIREMENT_KEY);
        this.retirementUncertain =
          receipt?.status === "requested" && !!ctx.container?.running;
        if (receipt?.status === "requested" && !ctx.container?.running) {
          await ctx.storage.put(IDLE_RETIREMENT_KEY, {
            intentId: receipt.intentId,
            status: "retired",
          });
        }
        if (ctx.container?.running) await this.configureRunning();
      });
  }

  private requireOperation(): NativeAdmission {
    const admission = nativeAdmissions.getStore();
    if (!admission || this.destroying)
      throw new Error("Project operation fence required");
    return admission;
  }

  /** One durable admission decision, before any foreground source mutation. */
  async claimWorkspaceMutation(kind: "exec" | "other" = "other") {
    const prior = (await this.workspaceAdmission.inspect()).owner;
    const generation = this.container.running
      ? await this.physicalGeneration(this.roleDeadline())
      : null;
    if (
      prior?.physicalGeneration &&
      generation &&
      prior.physicalGeneration !== generation
    ) {
      await this.sourceContinuity.observe(generation);
      await this.workspaceAdmission.replacePhysical(
        prior.token,
        prior.epoch,
        prior.physicalGeneration,
        generation,
      );
    } else if (prior?.kind === "exec" && prior.executionId) {
      // An old request may have vanished. Reattach to the protected native
      // execution identity; a terminal result alone is not local settlement.
      try {
        const inspected = await this.inspectCommand(
          prior.executionId,
          { stdoutCursor: 0, stderrCursor: 0 },
          this.roleDeadline(),
        );
        if (inspected.activity === "settled")
          await this.workspaceAdmission.release(prior.token, prior.epoch);
      } catch {
        // Failed observation leaves the exact owner visible to the contender.
      }
    }
    return this.workspaceAdmission.claim(generation, kind);
  }

  async currentSourceGeneration(token: string) {
    if (!(await this.validateOwnerGeneration(token))) return null;
    return this.workspaceAdmission.current(token);
  }

  async advanceSourceGeneration(token: string) {
    if (!(await this.validateOwnerGeneration(token))) return null;
    return this.workspaceAdmission.advance(token);
  }

  private async validateOwnerGeneration(token: string): Promise<boolean> {
    const owner = (await this.workspaceAdmission.inspect()).owner;
    if (!owner || owner.token !== token) return false;
    if (!owner.physicalGeneration) return true;
    if (!this.container.running) return false;
    const generation = await this.physicalGeneration(this.roleDeadline());
    if (generation === owner.physicalGeneration) return true;
    await this.sourceContinuity.observe(generation);
    await this.workspaceAdmission.replacePhysical(
      token,
      owner.epoch,
      owner.physicalGeneration,
      generation,
    );
    return false;
  }

  async releaseWorkspaceMutation(token: string, epoch: number) {
    return this.workspaceAdmission.release(token, epoch);
  }

  async inspectWorkspaceCompletion(token: string, epoch: number) {
    return this.workspaceAdmission.completion(token, epoch);
  }

  async perform(
    token: string,
    operation: NativeOperation,
    args: unknown[],
  ): Promise<NativeOperationResult> {
    this.physicalActivity++;
    this.nativeCalls++;
    try {
      if (this.retirementUncertain && !this.container.running) {
        const receipt =
          await this.ctx.storage.get<IdleRetirementReceipt>(
            IDLE_RETIREMENT_KEY,
          );
        if (receipt) await this.inspectIdleRetirement(receipt.intentId);
        else this.retirementUncertain = false;
      }
      if (
        this.retirementUncertain &&
        this.container.running &&
        operation !== "retireIdleCompute"
      )
        return { kind: "ownership_revoked" };
      return await this.performAdmitted(token, operation, args);
    } catch (error) {
      throw captureNativeOrigin(
        error,
        this.env,
        this.ctx.id.name ?? "unknown",
        operation,
      );
    } finally {
      this.nativeCalls--;
    }
  }

  private async performAdmitted(
    token: string,
    operation: NativeOperation,
    args: unknown[],
  ): Promise<NativeOperationResult> {
    if (!NATIVE_OPERATIONS.includes(operation) || !Array.isArray(args))
      throw new TypeError("Invalid native operation");
    const projectId = this.ctx.id.name;
    if (!projectId) throw new Error("Project identity is missing");
    const effectId = crypto.randomUUID();
    const generation = this.container.running
      ? await this.physicalGeneration(this.roleDeadline())
      : null;
    if (!(await this.workspaceAdmission.beginNative(token, generation)))
      return { kind: "ownership_revoked" };
    const admission: NativeAdmission = { token, effectId, pending: new Set() };
    let settled = false;
    let failed = false;
    let preserveSource = false;
    let inspectSourceFailure = false;
    let result: NativeOperationResult = null;
    let primary: unknown;
    let hasPrimary = false;
    try {
      result = await nativeAdmissions.run(admission, () => {
        const method = this[operation] as (
          ...input: unknown[]
        ) => Promise<NativeOperationResult>;
        return method.apply(this, args);
      });
      failed =
        operation === "runCommand" &&
        !!result &&
        typeof result === "object" &&
        "execution_outcome" in result &&
        result.execution_outcome === "unknown";
      settled =
        operation === "startCommand"
          ? !!result &&
            typeof result === "object" &&
            "activity" in result &&
            result.activity === "settled"
          : !failed ||
            (operation === "runCommand" &&
              !!result &&
              typeof result === "object" &&
              "local_activity" in result &&
              result.local_activity === "settled");
    } catch (error) {
      primary = error;
      hasPrimary = true;
      failed = true;
      // A continuity denial is an admitted observation, not an unknown writer.
      // Its sticky owner evidence already fences unsafe source promotion.
      if (
        error instanceof VibeEasyError &&
        error.code === "workspace.source_continuity_unknown"
      )
        preserveSource = true;
      // Retirement owns a persistent inspect-first fence. Storage/RPC failure
      // cannot authorize admission recovery to issue a second destructive action.
      if (operation === "retireIdleCompute") preserveSource = true;
      if (operation === "backupSource" && typeof args[0] === "string") {
        // A provider rejection with no ready record is observable. Uncertain
        // helper cleanup/storage failures remain durable fenced effects.
        try {
          settled =
            (await this.sourceBackupReceipts.inspect(args[0]))?.status ===
            "failed";
          preserveSource = settled;
        } catch (inspection) {
          primary = new VibeEasyError("workspace.outcome_unknown", {
            cause: new AggregateError(
              [
                error,
                enrichError(inspection, {
                  phase: "source_backup.receiver_inspection",
                }),
              ],
              "Source backup and receiver receipt inspection failed",
              { cause: error },
            ),
          });
        }
      }
      inspectSourceFailure =
        typeof error === "object" &&
        error !== null &&
        this.settledSourceFailures.has(error);
      if (operation === "restoreSource" || operation === "verifySource") {
        // A refusal/verified provider failure or completed Git validation
        // cannot turn preserved source into a request to recycle compute.
        preserveSource =
          SandboxBackupError.is(error) ||
          SandboxFileError.is(error) ||
          (error instanceof VibeEasyError &&
            error.code === "workspace.unavailable");
      }
    }
    // Drain continuations even when a local deadline has already rejected.
    // RPC/session loss cannot free an admission behind this receiver.
    try {
      await settleNativeWork(admission);
      if (this.unknownSourceHelpers.has(admission)) preserveSource = false;
      else if (inspectSourceFailure) preserveSource = true;
      const localSettled =
        settled ||
        preserveSource ||
        (hasPrimary && primary instanceof TypeError) ||
        (operation === "runCommand" &&
          !!result &&
          typeof result === "object" &&
          "local_activity" in result &&
          result.local_activity === "settled") ||
        (operation === "startCommand" &&
          !!result &&
          typeof result === "object" &&
          "activity" in result &&
          result.activity === "settled");
      const commandStillActive =
        operation === "startCommand" &&
        !!result &&
        typeof result === "object" &&
        "activity" in result &&
        result.activity !== "settled";
      const acknowledged = commandStillActive
        ? true
        : await this.workspaceAdmission.settleNative(
            token,
            localSettled && !this.unknownSourceHelpers.has(admission),
          );
      if (!acknowledged) throw new Error("native_receiver_settlement_refused");
    } catch (settlement) {
      // A failed required settlement cannot report success or replay-safe failure.
      // The durable Sandbox control record remains pending or unknown.
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: hasPrimary
          ? new AggregateError(
              [primary, settlement],
              "Native operation and settlement failed",
              { cause: primary },
            )
          : settlement,
        diagnostic: { phase: "native.receiver_settlement" },
      });
    }
    if (hasPrimary) throw primary;
    return result;
  }

  private get container(): Container {
    if (!this.ctx.container)
      throw new Error("ProjectSandbox container binding is missing");
    return this.ctx.container;
  }

  private get sourceBackups(): DirectoryBackup {
    this.sourceBackupsValue ??= new DirectoryBackup(
      {
        exec: async (argv, options) => {
          const admission = nativeAdmissions.getStore();
          try {
            const process = await this.container.exec(argv, options);
            // SDK abort may return before helper cleanup. Keep admission until
            // exit and preserve uncertainty if launch/exit cannot be observed.
            trackNativeWork(
              process.exitCode.catch((error) => {
                if (admission) this.unknownSourceHelpers.add(admission);
                throw error;
              }),
            );
            return process;
          } catch (error) {
            if (admission) this.unknownSourceHelpers.add(admission);
            throw error;
          }
        },
        interceptOutboundHttp: (host, handler) =>
          this.container.interceptOutboundHttp(host, handler),
      },
      this.ctx.exports.DirectoryBackupGateway,
      SOURCE_BACKUP_STORAGE,
    );
    return this.sourceBackupsValue;
  }

  private get inactivityMs(): number {
    return sandboxInactivityTimeoutMs(this.env.SANDBOX_SLEEP_AFTER);
  }

  private async configureRunning(): Promise<void> {
    await this.sourceBackups.intercept();
    await this.container.setInactivityTimeout(this.inactivityMs);
    await this.armWorkAlarm();
  }

  private localSource(deadlineMs: number) {
    const config = getRuntimeConfig(this.env);
    return new LocalGitSource(
      this,
      config.workspace,
      OperationDeadline.fromDeadline(deadlineMs, config.operations),
    );
  }

  /** Caller holds ProjectSandbox admission and quiesces controlled source writers. */
  async backupSource(
    operationId: string,
    deadlineMs: number,
    message?: string,
  ) {
    this.requireOperation();
    return this.sourceBackupReceipts.capture(operationId, async () => {
      await this.ensureCompute(deadlineMs);
      await this.requireSourceRolesStopped(deadlineMs);
      const git = this.localSource(deadlineMs);
      const commit_sha = await git.prepare(message);
      await git.verify(commit_sha);
      await git.verifyBackupPolicy(SOURCE_BACKUP_EXCLUSIONS);
      const record = SourceBackupRecordSchema.parse(
        await withNativeDeadline(deadlineMs, (signal) =>
          this.sourceBackups.backup({
            dir: PROJECT_DIR,
            gitignore: true,
            exclude: SOURCE_BACKUP_EXCLUSIONS,
            signal,
          }),
        ),
      );
      try {
        await git.verify(commit_sha);
        await git.verifyBackupPolicy(SOURCE_BACKUP_EXCLUSIONS);
      } catch (cause) {
        // Even uncertain post-observation cannot accept this artifact. Delete is
        // convergent; if deletion fails the receipt/fence remains pending.
        try {
          await this.sourceBackupReceipts.retire(operationId, record, () =>
            withNativeDeadline(deadlineMs, (signal) =>
              this.sourceBackups.delete(record, { signal }),
            ),
          );
        } catch (retirement) {
          throw new AggregateError(
            [
              cause,
              enrichError(retirement, {
                phase: "source_backup.rejected_retirement",
              }),
            ],
            "Source verification and rejected backup retirement failed",
            { cause },
          );
        }
        throw new SourceCaptureRejected(
          "source_changed_or_unverifiable_after_backup",
          { cause },
        );
      }
      return { record, commit_sha };
    });
  }

  private async requireSourceRolesStopped(deadlineMs: number) {
    for (const role of ["dev", "semantic"] as const) {
      if ((await this.inspectRole(role, deadlineMs))?.state === "running")
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("source_writer_role_running"),
        });
    }
  }

  /** Cold restore only. On RPC loss inspect exact Git state before any retry. */
  async restoreSource(
    input: SourceBackupRecord,
    expectedSha: string,
    deadlineMs: number,
  ): Promise<void> {
    this.requireOperation();
    const record = SourceBackupRecordSchema.parse(input);
    if (!/^[0-9a-f]{40}$/.test(expectedSha))
      throw new TypeError("Invalid source SHA");
    await this.ensureCompute(deadlineMs);
    await this.requireSourceRolesStopped(deadlineMs);
    // lexists also rejects a dangling symlink; never replace any existing target.
    const absent = await runLocalCommand(
      this,
      ["sh", "-c", 'test ! -e "$1" && test ! -L "$1"', "sh", PROJECT_DIR],
      {
        cwd: "/workspace",
        deadline: OperationDeadline.fromDeadline(
          deadlineMs,
          getRuntimeConfig(this.env).operations,
        ),
        maxOutputBytes: 256,
      },
    );
    if (absent.execution_outcome !== "completed" || absent.timed_out)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("source_target_inspection_unknown"),
      });
    if (absent.exit_code !== 0)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("source_restore_target_exists"),
      });
    try {
      await withNativeDeadline(deadlineMs, (signal) =>
        this.sourceBackups.restore(record, { signal }),
      );
    } catch (error) {
      // Once the helper has exited, the target is whole or unchanged. Preserve
      // either state for exact inspection; an unknown helper still requires fencing.
      if (typeof error === "object" && error !== null)
        this.settledSourceFailures.add(error);
      throw error;
    }
    // Validation failures preserve the complete restored directory for inspection.
    await this.localSource(deadlineMs).verify(expectedSha);
  }

  /** Exact validation for lost-restore response recovery; never writes or removes source. */
  async verifySource(expectedSha: string, deadlineMs: number): Promise<void> {
    this.requireOperation();
    if (!this.container.running) throw continuityUnknown("source_compute_cold");
    await this.localSource(deadlineMs).verify(expectedSha);
  }

  /** Passive durable inspection remains available after RPC loss or compute destruction. */
  inspectSourceBackup(operationId: string) {
    return this.sourceBackupReceipts.inspect(operationId);
  }

  /** Before any hydration or checkpoint preparation; observation never wakes compute. */
  async sourceContinuityRequiresBaseline(deadlineMs: number): Promise<boolean> {
    this.requireOperation();
    const generation = this.container.running
      ? await this.inspectGeneration(deadlineMs)
      : null;
    if (await this.sourceContinuity.requiresBaseline(generation)) return true;
    try {
      await withNativeDeadline(deadlineMs, (signal) =>
        nativeFiles(this.container).lstat(PROJECT_DIR, { signal }),
      );
      return false;
    } catch (error) {
      if (missingFile(error)) return true;
      throw continuityUnknown("source_directory_observation_unknown");
    }
  }

  /** Before any hydration or checkpoint preparation; observation never wakes compute. */
  async admitSourceContinuity(
    bootstrap: boolean,
    baseline: {
      id: string;
      sha256: string;
      commitSha: string;
      checkpointId: string | undefined;
    } | null,
    deadlineMs: number,
    sourceAbsent = false,
  ): Promise<void> {
    this.requireOperation();
    const destruction = await this.inspectDestruction();
    const generation = this.container.running
      ? await this.inspectGeneration(deadlineMs)
      : null;
    await this.sourceContinuity.admit(
      generation,
      bootstrap,
      baseline,
      destruction !== null && destruction.continuityRisk !== false,
      undefined,
      sourceAbsent,
    );
  }

  async checkpointContinuityPosition(
    deadlineMs: number,
  ): Promise<ContinuityPosition> {
    this.requireOperation();
    const generation = await this.inspectGeneration(deadlineMs);
    if (!generation) throw continuityUnknown("checkpoint_compute_cold");
    return this.sourceContinuity.position(generation);
  }

  async establishSourceContinuity(deadlineMs: number): Promise<void> {
    this.requireOperation();
    const generation = await this.inspectGeneration(deadlineMs);
    if (!generation) throw continuityUnknown("prepared_source_compute_cold");
    await this.sourceContinuity.establish(generation);
  }

  async coverCheckpointContinuity(
    position: ContinuityPosition,
    checkpoint: CheckpointCoverage,
    deadlineMs: number,
  ): Promise<boolean> {
    this.requireOperation();
    if ((await this.inspectGeneration(deadlineMs)) !== position.generation)
      return false;
    return this.sourceContinuity.cover(position, checkpoint);
  }

  /** Exact read-only receipt for a lost coverage response. */
  inspectCheckpointCoverage(
    position: ContinuityPosition,
    checkpoint: CheckpointCoverage,
  ) {
    return this.sourceContinuity.covered(position, checkpoint);
  }

  private async forwardPort(
    request: Request,
    port: typeof DEV_SERVER_PORT | typeof SEMANTIC_PORT,
    deadlineMs?: number,
  ): Promise<Response> {
    if (!this.container.running || this.destroying || this.retirementUncertain)
      return new Response("Runtime unavailable", { status: 503 });
    this.physicalActivity++;
    this.nativeRequests++;
    let released = false;
    let streaming = false;
    const release = () => {
      if (!released) {
        released = true;
        this.nativeRequests--;
      }
    };
    const headers = new Headers(request.headers);
    for (const name of [
      "cf-container-target-port",
      "x-sandbox-port",
      "x-vibeeasy-sandbox-port",
      "x-vibeeasy-sandbox-proxy",
    ])
      headers.delete(name);
    headers.set("host", `localhost:${port}`);
    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = `localhost:${port}`;
    // Forward once; HTTP verbs, including GET, can carry side effects.
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.max(
        1,
        Math.min(
          getRuntimeConfig(this.env).operations.defaultOperationTimeoutMs,
          deadlineMs === undefined ? Infinity : deadlineMs - Date.now(),
        ),
      ),
    );
    const init: RequestInit & { duplex: "half" } = {
      duplex: "half",
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
      signal: controller.signal,
    };
    try {
      const response = await this.container
        .getTcpPort(port)
        .fetch(new Request(url, init));
      if (response.status === 101 || response.webSocket) {
        try {
          response.webSocket?.close(1008);
        } catch {
          /* Unaccepted/already closed. */
        }
        throw new TypeError("Native private HTTP upgrades forbidden");
      }
      streaming = true;
      return retainNativeResponse(response, release);
    } finally {
      clearTimeout(timer);
      if (!streaming) release();
    }
  }

  /** Passive conservative observation includes unmanaged/background writers and sockets. */
  mutableRuntimeActive(): boolean {
    return this.container.running && !this.destroying;
  }

  /** Separate trusted call path; a visitor header can never select this port. */
  async fetchSemantic(request: Request): Promise<Response> {
    this.requireOperation();
    if (request.headers.has("upgrade"))
      throw new TypeError("Semantic upgrades forbidden");
    return this.forwardPort(request, SEMANTIC_PORT);
  }

  /** Capture passive failures before RPC reconstruction; admitted work has its own owner. */
  private async observeNative<T>(
    operation: string,
    observe: () => Promise<T>,
  ): Promise<T> {
    try {
      return await observe();
    } catch (error) {
      enrichError(error, { phase: `native.observation.${operation}` });
      if (nativeAdmissions.getStore()) throw error;
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "source_capture_busy"
      )
        throw error;
      throw captureNativeOrigin(
        error,
        this.env,
        this.ctx.id.name ?? "unknown",
        operation,
      );
    }
  }

  async inspectGeneration(deadlineMs: number): Promise<string | null> {
    return this.observeNative("inspectGeneration", async () => {
      if (!this.container.running || this.destroying) return null;
      return this.physicalGeneration(deadlineMs);
    });
  }

  /** Passive, generation-bound source lane. It never starts compute or claims mutation. */
  async captureSourceFiles(
    attempt: string,
    expectedGeneration: string,
    deadlineMs: number,
    baseline: SourceManifest | null = null,
  ): Promise<StagedSourceCapture | null> {
    return this.observeNative("captureSourceFiles", async () => {
      if (
        !this.container.running ||
        this.destroying ||
        this.retirementUncertain
      )
        return null;
      const generation = await this.physicalGeneration(deadlineMs);
      if (generation !== expectedGeneration)
        throw new Error("Native source capture generation changed");
      const capture = await captureSourceFiles(
        this.container,
        attempt,
        generation,
        deadlineMs,
        baseline,
        getQuotaPolicy(this.env).workspace,
      );
      if (
        !this.container.running ||
        generation !== (await this.physicalGeneration(deadlineMs))
      )
        throw new Error("Native source capture generation changed");
      return capture;
    });
  }

  async inspectSourceCapture(
    attempt: string,
    generation: string,
    deadlineMs: number,
  ) {
    return this.observeNative("inspectSourceCapture", async () => {
      if (
        !this.container.running ||
        generation !== (await this.physicalGeneration(deadlineMs))
      )
        throw new Error("Native source capture generation changed");
      return inspectSourceCapture(
        this.container,
        attempt,
        generation,
        deadlineMs,
        getQuotaPolicy(this.env).workspace,
      );
    });
  }

  async inspectSourceCaptureIfPresent(
    attempt: string,
    generation: string,
    deadlineMs: number,
  ) {
    return this.observeNative("inspectSourceCaptureIfPresent", async () => {
      if (
        !this.container.running ||
        generation !== (await this.physicalGeneration(deadlineMs))
      )
        throw new Error("Native source capture generation changed");
      return inspectSourceCaptureIfPresent(
        this.container,
        attempt,
        generation,
        deadlineMs,
        getQuotaPolicy(this.env).workspace,
      );
    });
  }

  async openCapturedFile(
    capture: StagedSourceCapture,
    index: number,
    deadlineMs: number,
  ) {
    return this.observeNative("openCapturedFile", async () => {
      if (
        !this.container.running ||
        capture.generation !== (await this.physicalGeneration(deadlineMs))
      )
        throw new Error("Native source capture generation changed");
      const bytes = await openCapturedFile(
        this.container,
        capture,
        index,
        deadlineMs,
        getQuotaPolicy(this.env).workspace,
      );
      if (capture.generation !== (await this.physicalGeneration(deadlineMs)))
        throw new Error("Native source capture generation changed");
      return bytes;
    });
  }

  async releaseSourceCapture(
    attempt: string,
    generation: string,
    deadlineMs: number,
  ) {
    return this.observeNative("releaseSourceCapture", async () => {
      if (
        !this.container.running ||
        generation !== (await this.physicalGeneration(deadlineMs))
      )
        throw new Error("Native source capture generation changed");
      await releaseSourceCapture(
        this.container,
        attempt,
        generation,
        deadlineMs,
        getQuotaPolicy(this.env).workspace,
      );
    });
  }

  /** Prepared source only: no dev role, HTTP, preparation or durable activity. */
  async observePreparedSource(deadlineMs: number): Promise<Uint8Array | null> {
    return this.observeNative("observePreparedSource", async () => {
      if (
        !this.container.running ||
        this.destroying ||
        this.retirementUncertain
      )
        return null;
      const generation = await this.physicalGeneration(deadlineMs);
      const safe = () =>
        withNativeDeadline(deadlineMs, async () => {
          return this.sourceContinuity.prepared(generation);
        });
      if (!(await safe())) return null;
      const marker = await withNativeDeadline(deadlineMs, async (signal) => {
        const files = nativeFiles(this.container, MAX_FILE_BYTES);
        try {
          const source = await files.lstat(PROJECT_DIR, { signal });
          const git = await files.lstat(`${PROJECT_DIR}/.git`, { signal });
          if (source.type !== "directory" || git.type !== "directory")
            return null;
        } catch (error) {
          if (missingFile(error)) return null;
          throw error;
        }
        return readNativeFile(
          files,
          "/workspace/.vibeeasy-prepared.json",
          MAX_FILE_BYTES,
          signal,
        );
      });
      if (
        !this.container.running ||
        this.destroying ||
        generation !== (await this.physicalGeneration(deadlineMs)) ||
        !(await safe())
      )
        return null;
      return marker;
    });
  }

  async observePrepared(deadlineMs: number): Promise<Uint8Array | null> {
    if (!this.container.running || this.destroying) return null;
    const generation = await this.physicalGeneration(deadlineMs);
    const role = await this.inspectRole("dev", deadlineMs);
    if (role?.state !== "running" || role.generation !== generation)
      return null;
    const response = await withNativeDeadline(deadlineMs, () =>
      this.forwardPort(
        new Request("http://localhost:5173/"),
        DEV_SERVER_PORT,
        deadlineMs,
      ),
    );
    void response.body?.cancel().catch(() => {});
    if (response.status < 200 || response.status >= 500) return null;
    const marker = await withNativeDeadline(deadlineMs, (signal) =>
      readNativeFile(
        nativeFiles(this.container, MAX_FILE_BYTES),
        "/workspace/.vibeeasy-prepared.json",
        MAX_FILE_BYTES,
        signal,
      ),
    );
    if (
      !this.container.running ||
      generation !== (await this.physicalGeneration(deadlineMs))
    )
      return null;
    return marker;
  }

  /** Passive observation never creates compute or runs a readiness probe. */
  inspectCompute(): { status: "cold" | "starting" | "available" } {
    if (!this.container.running) return { status: "cold" };
    return { status: this.initialized ? "available" : "starting" };
  }

  /** One passive RPC. Component failures remain visible without masking source. */
  async observeWorkspace(deadlineMs: number) {
    return this.observeNative("observeWorkspace", async () => {
      const compute = this.inspectCompute().status;
      const observedAt = Date.now();
      const read = async <T>(operation: () => Promise<T>, storage = false) => {
        try {
          return { value: await operation(), error: null };
        } catch (error) {
          if (storage) {
            enrichError(error, {
              phase: "native.observation.workspace_admission",
            });
            captureNativeOrigin(
              error,
              this.env,
              this.ctx.id.name ?? "unknown",
              "observeWorkspace.admission",
            );
          }
          // The original exception is captured by its native boundary. Only a
          // fixed category crosses the public status projection.
          const message = error instanceof Error ? error.message : "";
          const category =
            /role_(?:supervisor|child|identity|launch|group|generation)[a-z_]*|record_invalid|prepared_source_[a-z_]*|native_[a-z_]+/.exec(
              message,
            )?.[0];
          return { value: null, error: category ?? "observation_failed" };
        }
      };
      if (compute === "cold")
        return {
          compute,
          observedAt,
          source: { value: null, error: null },
          generation: { value: null, error: null },
          dev: { value: null, error: null },
          semantic: { value: null, error: null },
          command: await read(() => this.workspaceAdmission.inspect(), true),
          execution: { value: null, error: null },
        };
      const source = await read(() => this.observePreparedSource(deadlineMs));
      const generation = await read(() => this.physicalGeneration(deadlineMs));
      const dev = await read(() => this.inspectRole("dev", deadlineMs));
      const semantic = await read(() =>
        this.inspectRole("semantic", deadlineMs),
      );
      const initialCommand = await read(
        () => this.workspaceAdmission.inspect(),
        true,
      );
      const executionId =
        initialCommand.value?.owner?.executionId ??
        initialCommand.value?.lastExecutionId;
      const execution = executionId
        ? await read(async () => {
            const result = await this.inspectCommand(
              executionId,
              { stdoutCursor: 0, stderrCursor: 0 },
              deadlineMs,
            );
            return {
              status: result.status,
              commandStatus: result.commandStatus,
              activity: result.activity,
              executionOutcome: result.executionOutcome,
              truncated: result.truncated,
            };
          })
        : { value: null, error: null };
      // Native inspection can settle a foreground admission. Read its state
      // again so this projection does not pair a settled receipt with a stale
      // active owner. A concurrently replaced last ID remains unknown.
      const command = executionId
        ? await read(() => this.workspaceAdmission.inspect(), true)
        : initialCommand;
      const currentExecutionId =
        command.value?.owner?.executionId ?? command.value?.lastExecutionId;
      return {
        compute,
        observedAt,
        source,
        generation,
        dev,
        semantic,
        command,
        execution:
          executionId && currentExecutionId !== executionId
            ? { value: null, error: "command_observation_raced" }
            : execution,
      };
    });
  }

  /** Physical availability only; source/dev-server readiness belongs to the IDE. */
  async ensureCompute(
    deadlineMs = Date.now() +
      getRuntimeConfig(this.env).operations.defaultOperationTimeoutMs,
  ): Promise<{ status: "available" }> {
    this.requireOperation();
    if (this.destroying)
      throw new Error("ProjectSandbox destruction is in progress");
    let observeGeneration = false;
    if (this.setup === null || (!this.container.running && this.initialized)) {
      observeGeneration = true;
      this.initialized = false;
      const generation = ++this.generation;
      this.setup = this.startAndConfigure(generation, deadlineMs).catch(
        (error: unknown) => {
          if (generation === this.generation) {
            this.setup = null;
            this.initialized = false;
          }
          // Preserve uncertain user work. A setup/RPC failure is never a reset.
          throw error;
        },
      );
    }
    await this.setup;
    const admission = nativeAdmissions.getStore();
    if (
      admission &&
      this.container.running &&
      (await this.workspaceAdmission.current(admission.token)) !== null
    ) {
      const generation = await this.physicalGeneration(deadlineMs);
      if (
        !(await this.workspaceAdmission.pinGeneration(
          admission.token,
          generation,
        ))
      )
        throw new Error("workspace_physical_generation_changed");
    }
    // Retain replacement evidence before any subsequent source I/O can hide it.
    const continuity = observeGeneration
      ? await this.ctx.storage.get("source-continuity")
      : undefined;
    if (continuity !== undefined)
      await this.sourceContinuity.observe(
        await this.physicalGeneration(deadlineMs),
      );
    return { status: "available" };
  }

  private async startAndConfigure(
    generation: number,
    deadlineMs: number,
  ): Promise<void> {
    if (!this.container.running) {
      this.container.start({
        image: this.container.images[PROJECT_SANDBOX_POLICY.imageKey],
        instance: PROJECT_SANDBOX_POLICY.instance,
        enableInternet: true,
        env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
      });
    }
    await this.configureRunning();
    if (generation !== this.generation || this.destroying)
      throw new Error("ProjectSandbox readiness was interrupted");
    // A fixed, output-free native exec proves physical readiness. No source
    // mutation, shim protocol assumption, unbounded buffering or monitor wait.
    await withNativeDeadline(deadlineMs, async (signal) => {
      const process = await execNative(this.container, ["/usr/bin/true"], {
        cwd: "/workspace",
        env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
        stdout: "ignore",
        stderr: "ignore",
        signal,
      });
      if ((await waitForNative(process.exitCode, signal)) !== 0)
        throw new Error("ProjectSandbox readiness probe failed");
      if (generation !== this.generation || !this.container.running)
        throw new Error("ProjectSandbox readiness was interrupted");
      this.initialized = true;
    });
  }

  private async admitCommand(
    input: CommandInput,
    executionId: string,
  ): Promise<{ intent: NativeCommandIntent; cleanupMs: number } | null> {
    const admission = this.requireOperation();
    if (!admission.effectId || !this.ctx.id.name)
      throw new Error("Native command admission identity missing");
    validateCommand(input);
    if (!z.uuid().safeParse(executionId).success)
      throw new TypeError("Invalid native execution ID");
    if (input.deadlineMs <= Date.now()) return null;
    if (await this.ctx.storage.get(`native-command:${executionId}`))
      throw new Error("Native execution identity already exists; inspect it");
    await withNativeDeadline(input.deadlineMs, () =>
      this.ensureCompute(input.deadlineMs),
    );
    if (input.deadlineMs <= Date.now()) return null;
    await this.sourceContinuity.dirty();
    const generation = await this.physicalGeneration(input.deadlineMs);
    // The DO intent survives its own eviction; the root claim remains the
    // authoritative admission and terminal evidence in surviving compute.
    const intent: NativeCommandIntent = {
      executionId,
      projectId: this.ctx.id.name,
      ownerToken: admission.token,
      effectId: admission.effectId,
      generation,
      createdAt: Date.now(),
      deadlineMs: input.deadlineMs,
      maxOutputBytes: input.maxOutputBytes,
    };
    const created = await this.workspaceAdmission.command(intent);
    if (!created)
      throw new Error("Native execution identity already exists; inspect it");
    const cleanupMs = Math.min(
      GROUP_CLEANUP_MS,
      Math.floor((input.deadlineMs - Date.now()) / 4),
    );
    return { intent, cleanupMs };
  }

  async runCommand(input: CommandInput): Promise<CommandReply> {
    const admitted = await this.admitCommand(input, crypto.randomUUID());
    if (!admitted) return { kind: "not_started" };
    const { intent, cleanupMs } = admitted;
    const result = await supervisedJson(
      this.container,
      "foreground",
      {
        ...input,
        cleanupMs,
        token: intent.executionId,
        generation: intent.generation,
        projectId: intent.projectId,
        ownerToken: intent.ownerToken,
        effectId: intent.effectId,
      },
      input.deadlineMs,
      Math.ceil((input.maxOutputBytes * 4) / 3) + 4096,
    );
    return commandReply(result, input.maxOutputBytes);
  }

  /** An application service issues the ID before RPC; a lost reply is inspected by ID. */
  async startCommand(
    input: CommandInput,
    executionId: string,
  ): Promise<CommandInspection> {
    const admitted = await this.admitCommand(input, executionId);
    if (!admitted)
      return {
        ...this.unavailableCommand(executionId),
        status: "terminal",
        commandStatus: "not_started",
        activity: "settled",
        phase: "deadline_before_admission",
      };
    const { intent, cleanupMs } = admitted;
    const waitUntilMs = Math.min(
      input.deadlineMs,
      Date.now() + getRuntimeConfig(this.env).workspace.commandStartWaitMs,
    );
    const result = await supervisedJson(
      this.container,
      "foreground",
      {
        ...input,
        cleanupMs,
        token: intent.executionId,
        generation: intent.generation,
        projectId: intent.projectId,
        ownerToken: intent.ownerToken,
        effectId: intent.effectId,
        waitUntilMs,
        stdoutCursor: 0,
        stderrCursor: 0,
      },
      input.deadlineMs,
      100_000,
    );
    return commandInspection(result, input.maxOutputBytes);
  }

  private async commandIntent(
    executionId: string,
  ): Promise<NativeCommandIntent> {
    if (!z.uuid().safeParse(executionId).success)
      throw new TypeError("Invalid native execution ID");
    const intent = await this.ctx.storage.get<NativeCommandIntent>(
      `native-command:${executionId}`,
    );
    if (
      !intent ||
      intent.projectId !== this.ctx.id.name ||
      !Number.isSafeInteger(intent.maxOutputBytes)
    )
      throw new Error("Native execution identity unavailable");
    return intent;
  }

  private unavailableCommand(executionId: string): CommandInspection {
    return {
      executionId,
      status: "unavailable",
      commandStatus: "unknown",
      activity: "unknown",
      executionOutcome: "unknown",
      exitCode: null,
      signal: null,
      outputFailure: false,
      truncated: false,
      stdout: "",
      stderr: "",
      stdoutCursor: 0,
      stderrCursor: 0,
    };
  }

  private async observeCommand(
    executionId: string,
    cursor: CommandCursor,
    mode: "command-inspect" | "command-wait" | "command-cancel",
    deadlineMs: number,
    waitUntilMs = Date.now(),
    signal?: AbortSignal,
  ): Promise<CommandInspection> {
    const intent = await this.commandIntent(executionId);
    if (
      !Number.isSafeInteger(cursor.stdoutCursor) ||
      cursor.stdoutCursor < 0 ||
      !Number.isSafeInteger(cursor.stderrCursor) ||
      cursor.stderrCursor < 0 ||
      cursor.stdoutCursor > intent.maxOutputBytes ||
      cursor.stderrCursor > intent.maxOutputBytes
    )
      throw new TypeError("Invalid native command cursor");
    if (!this.container.running || this.destroying || this.retirementUncertain)
      return this.unavailableCommand(executionId);
    if ((await this.physicalGeneration(deadlineMs)) !== intent.generation)
      return this.unavailableCommand(executionId);
    const value = await supervisedJson(
      this.container,
      mode,
      {
        token: executionId,
        generation: intent.generation,
        projectId: intent.projectId,
        ownerToken: intent.ownerToken,
        effectId: intent.effectId,
        maxOutputBytes: intent.maxOutputBytes,
        stdoutCursor: cursor.stdoutCursor,
        stderrCursor: cursor.stderrCursor,
        waitUntilMs,
        deadlineMs: intent.deadlineMs,
      },
      deadlineMs,
      100_000,
      signal,
    );
    const result = commandInspection(value, intent.maxOutputBytes);
    if (result.activity === "settled")
      await this.workspaceAdmission.settleNative(intent.ownerToken, true);
    return result;
  }

  /** Passive and cold-safe; callers authorize Project membership before RPC. */
  async inspectCommand(
    executionId: string,
    cursor: CommandCursor,
    deadlineMs: number,
  ): Promise<CommandInspection> {
    return this.observeNative("inspectCommand", () =>
      this.observeCommand(executionId, cursor, "command-inspect", deadlineMs),
    );
  }

  /** One bounded native observation under one DO RPC. */
  private async waitCommand(
    executionId: string,
    cursor: CommandCursor,
    requestedMs: number,
    deadlineMs: number,
    signal?: AbortSignal,
  ): Promise<CommandInspection> {
    if (
      !Number.isSafeInteger(requestedMs) ||
      requestedMs < 0 ||
      requestedMs > 30_000
    )
      throw new TypeError("Invalid native command wait");
    const effectiveMs = Math.max(
      0,
      Math.min(
        requestedMs,
        getRuntimeConfig(this.env).workspace.commandInspectionWaitMs,
        deadlineMs - Date.now() - 1_000,
      ),
    );
    if (effectiveMs === 0)
      return this.inspectCommand(executionId, cursor, deadlineMs);
    if (
      this.waitingCommandInspections >=
      getQuotaPolicy(this.env).observation.maxWaitingCommandInspections
    ) {
      const result = await this.inspectCommand(executionId, cursor, deadlineMs);
      return result.status === "running"
        ? { ...result, status: "saturated", retryAfterMs: 1_000 }
        : result;
    }
    this.waitingCommandInspections++;
    try {
      return await this.observeCommand(
        executionId,
        cursor,
        "command-wait",
        deadlineMs,
        Date.now() + effectiveMs,
        signal,
      );
    } catch (error) {
      if (signal?.aborted) throw error;
      enrichError(error, { phase: "native.observation.waitCommand" });
      throw captureNativeOrigin(
        error,
        this.env,
        this.ctx.id.name ?? "unknown",
        "waitCommand",
      );
    } finally {
      this.waitingCommandInspections--;
    }
  }

  async cancelCommand(
    executionId: string,
    cursor: CommandCursor,
    deadlineMs: number,
  ): Promise<CommandInspection> {
    return this.observeCommand(
      executionId,
      cursor,
      "command-cancel",
      deadlineMs,
      Math.min(
        deadlineMs - 1_000,
        Date.now() +
          getRuntimeConfig(this.env).workspace.commandInspectionWaitMs,
      ),
    );
  }

  /** Private binding-only wait transport; RPC does not carry disconnect signals. */
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (
      request.method !== "POST" ||
      (path !== "/private/command-wait" && path !== "/private/command-cancel")
    )
      return new Response(null, { status: 404 });
    try {
      const bytes = await boundedBytes(request.body, 4096, request.signal);
      const input = z
        .object({
          executionId: z.uuid(),
          stdoutCursor: z.number().int().safe().nonnegative(),
          stderrCursor: z.number().int().safe().nonnegative(),
          requestedMs: z.number().int().safe().min(0).max(30_000),
          deadlineMs: z.number().int().safe(),
        })
        .parse(JSON.parse(new TextDecoder().decode(bytes)));
      const result =
        path === "/private/command-cancel"
          ? await this.cancelCommand(input.executionId, input, input.deadlineMs)
          : await this.waitCommand(
              input.executionId,
              input,
              input.requestedMs,
              input.deadlineMs,
              request.signal,
            );
      return Response.json(result);
    } catch (error) {
      if (request.signal.aborted) return new Response(null, { status: 499 });
      throw error;
    }
  }

  async readVerificationImage(
    relative: string,
    deadlineMs: number,
  ): Promise<Uint8Array | null> {
    this.requireOperation();
    const path = VerificationImagePathSchema.parse(relative);
    if (!this.container.running || this.destroying || this.retirementUncertain)
      return null;
    const generation = await this.physicalGeneration(deadlineMs);
    const bytes = await pinnedSource(
      this.container,
      "verification",
      `${VERIFICATION_DIR}/${path}`,
      deadlineMs,
      (files, pin, signal) =>
        readNativeFile(
          files,
          pin.path,
          WORKSPACE_IMAGE_LIMITS.maxBytes,
          signal,
          false,
        ),
      WORKSPACE_IMAGE_LIMITS.maxBytes,
    );
    if (
      !this.container.running ||
      this.destroying ||
      (await this.physicalGeneration(deadlineMs)) !== generation
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("verification_runtime_replaced"),
      });
    return bytes;
  }

  async readSource(
    path: string,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<Uint8Array | null> {
    this.requireOperation();
    internalPath(path);
    if (!path.startsWith(`${PROJECT_DIR}/`))
      throw new TypeError("Invalid source path");
    if (
      !Number.isSafeInteger(maxBytes) ||
      maxBytes < 1 ||
      maxBytes > MAX_FILE_BYTES
    )
      throw new TypeError("Source file bound exceeded");
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    return pinnedSource(
      this.container,
      "read",
      path,
      deadlineMs,
      (files, pin, signal) =>
        readNativeFile(files, pin.path, maxBytes, signal, false),
      maxBytes,
    );
  }

  async writeSource(
    path: string,
    content: Uint8Array,
    deadlineMs: number,
  ): Promise<void> {
    this.requireOperation();
    internalPath(path);
    if (!path.startsWith(`${PROJECT_DIR}/`))
      throw new TypeError("Invalid source path");
    if (content.byteLength > MAX_FILE_BYTES)
      throw new TypeError("Source file bound exceeded");
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    await this.sourceContinuity.dirty();
    await pinnedSource(
      this.container,
      "write",
      path,
      deadlineMs,
      async (files, pin, signal) => {
        await files.writeFile(pin.path, content, { signal });
        await files.rename(
          `${pin.parent}/${pin.temporary}`,
          `${pin.parent}/${pin.name}`,
          { signal },
        );
      },
    );
  }

  async readFile(
    path: string,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<Uint8Array | null> {
    this.requireOperation();
    internalPath(path);
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    return withNativeDeadline(deadlineMs, (signal) =>
      readNativeFile(
        nativeFiles(this.container, maxBytes),
        path,
        maxBytes,
        signal,
      ),
    );
  }

  async writeFile(
    path: string,
    content: Uint8Array,
    deadlineMs: number,
  ): Promise<void> {
    this.requireOperation();
    internalPath(path);
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    await withNativeDeadline(deadlineMs, (signal) =>
      atomicNativeWrite(nativeFiles(this.container), path, content, signal),
    );
  }

  async readArtifact(
    path: string,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<ReadableStream<Uint8Array>> {
    this.requireOperation();
    internalPath(path);
    if (
      !/^\/workspace\/\.vibeeasy\/snapshot-transfer\/[0-9a-f-]{36}\/snapshot\.sql$/.test(
        path,
      )
    )
      throw new TypeError("Invalid artifact path");
    if (
      !Number.isSafeInteger(maxBytes) ||
      maxBytes < 1 ||
      maxBytes > getQuotaPolicy(this.env).snapshots.maxSnapshotBytes
    )
      throw new TypeError("Invalid artifact bound");
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    // This artifact is capped by the snapshot quota. Drain its finite stdout
    // while the pinned SDK opens stderr control, as for other bounded reads.
    const files = nativeFiles(this.container, maxBytes);
    const stat = await withNativeDeadline(deadlineMs, (signal) =>
      files.lstat(path, { signal }),
    );
    if (stat.type !== "file" || stat.size < 1n || stat.size > BigInt(maxBytes))
      throw new Error("Invalid artifact size");
    const response = await withNativeDeadline(deadlineMs, (signal) =>
      files.readFile(path, { signal }),
    );
    if (!response.body) throw new Error("Artifact stream missing");
    const bounded = boundedSnapshotStream(
      response.body,
      Number(stat.size),
      maxBytes,
      Math.max(1, deadlineMs - Date.now()),
    );
    const reader = bounded.stream.getReader();
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const next = await reader.read();
          if (next.done) {
            bounded.dispose();
            reader.releaseLock();
            controller.close();
          } else controller.enqueue(next.value);
        } catch (error) {
          bounded.dispose();
          void reader.cancel().catch(() => {});
          controller.error(error);
        }
      },
      cancel(reason) {
        bounded.dispose();
        return reader.cancel(reason);
      },
    });
  }

  async writeArtifact(
    path: string,
    stream: ReadableStream<Uint8Array>,
    sizeBytes: number,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<void> {
    this.requireOperation();
    internalPath(path);
    if (
      !/^\/workspace\/\.vibeeasy\/snapshot-transfer\/[0-9a-f-]{36}\/restore\.sql$/.test(
        path,
      )
    )
      throw new TypeError("Invalid artifact path");
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 ||
      !Number.isSafeInteger(maxBytes) ||
      maxBytes < sizeBytes ||
      maxBytes > getQuotaPolicy(this.env).snapshots.maxSnapshotBytes
    )
      throw new TypeError("Invalid artifact bound");
    const bounded = boundedSnapshotStream(
      stream,
      sizeBytes,
      maxBytes,
      Math.max(1, deadlineMs - Date.now()),
    );
    try {
      await withNativeDeadline(deadlineMs, (signal) =>
        atomicNativeWrite(
          nativeFiles(this.container),
          path,
          bounded.stream,
          signal,
        ),
      );
    } finally {
      bounded.dispose();
    }
  }

  async removeFile(path: string, deadlineMs: number): Promise<void> {
    this.requireOperation();
    internalPath(path);
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    await withNativeDeadline(deadlineMs, (signal) =>
      nativeFiles(this.container).remove(path, { force: true, signal }),
    );
  }

  async mkdir(path: string, deadlineMs = this.roleDeadline()): Promise<void> {
    this.requireOperation();
    // Git admission also uses the workspace root itself.
    if (path !== "/workspace") internalPath(path);
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    await withNativeDeadline(deadlineMs, (signal) =>
      nativeFiles(this.container).mkdir(path, { recursive: true, signal }),
    );
  }

  /** Only the reserved staging tree is disposable on an inspected template retry. */
  async clearTemplateStaging(deadlineMs: number): Promise<void> {
    this.requireOperation();
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    await withNativeDeadline(deadlineMs, (signal) =>
      nativeFiles(this.container).remove(TEMPLATE_STAGING_DIR, {
        recursive: true,
        force: true,
        signal,
      }),
    );
  }

  /** Promote only the verified template staging tree without granting guest writes to /workspace. */
  async promoteTemplateStaging(
    deadlineMs: number,
  ): Promise<{ exitCode: number }> {
    this.requireOperation();
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    return withNativeDeadline(deadlineMs, async (signal) => {
      const process = await execNative(
        this.container,
        [
          "/usr/bin/mv",
          "--no-clobber",
          "-T",
          "--",
          TEMPLATE_STAGING_DIR,
          PROJECT_DIR,
        ],
        {
          cwd: "/workspace",
          env: executionEnvironment(),
          stdout: "ignore",
          stderr: "ignore",
          signal,
        },
      );
      // A timed-out caller never releases the admitted effect before exit settles.
      const exit = trackNativeWork(process.exitCode);
      return { exitCode: await waitForNative(exit, signal) };
    });
  }

  async exists(
    path: string,
    deadlineMs = this.roleDeadline(),
  ): Promise<{ exists: boolean }> {
    this.requireOperation();
    internalPath(path);
    await withNativeDeadline(deadlineMs, () => this.ensureCompute(deadlineMs));
    try {
      await withNativeDeadline(deadlineMs, (signal) =>
        nativeFiles(this.container).lstat(path, { signal }),
      );
      return { exists: true };
    } catch (error) {
      if (missingFile(error)) return { exists: false };
      throw error;
    }
  }

  private async physicalGeneration(deadlineMs: number): Promise<string> {
    const result = await supervisedJson(
      this.container,
      "generation",
      { token: crypto.randomUUID() },
      deadlineMs,
      4096,
    );
    return z.object({ generation: z.uuid() }).parse(result).generation;
  }

  private roleDeadline(): number {
    return Date.now() + getRuntimeConfig(this.env).workspace.commandTimeoutMs;
  }

  async inspectRole(
    role: ManagedRole,
    deadlineMs = this.roleDeadline(),
  ): Promise<RoleRecord | null> {
    return this.observeNative("inspectRole", async () => {
      if (!this.container.running) return null;
      const generation = await this.physicalGeneration(deadlineMs);
      const value = await supervisedJson(
        this.container,
        "inspect",
        { role, generation, deadlineMs },
        deadlineMs,
        16384,
      );
      return value === null ? null : roleRecord(value, role);
    });
  }

  async startRole(role: ManagedRole, input: CommandInput): Promise<RoleRecord> {
    this.requireOperation();
    validateCommand(input);
    await withNativeDeadline(input.deadlineMs, () =>
      this.ensureCompute(input.deadlineMs),
    );
    await this.sourceContinuity.dirty();
    const generation = await this.physicalGeneration(input.deadlineMs);
    const value = await supervisedJson(
      this.container,
      "start",
      {
        ...input,
        role,
        generation,
        token: crypto.randomUUID(),
        cleanupMs: GROUP_CLEANUP_MS,
        // Readiness is bounded by input.deadlineMs; the managed server itself is
        // stopped by role ownership or native inactivity, not a permanent DO wait.
        deadlineMs: input.deadlineMs,
        roleDeadlineMs: null,
      },
      input.deadlineMs,
      16384,
    );
    const record = roleRecord(value, role);
    if (
      record.state !== "running" ||
      record.generation !== generation ||
      record.cwd !== input.cwd ||
      record.runtimeIdentity !== input.runtimeIdentity ||
      record.command.join("\0") !== input.argv.join("\0")
    )
      throw new Error("Managed role generation or command mismatch");
    return record;
  }

  async stopRole(
    role: ManagedRole,
    deadlineMs: number,
    expectedId?: string,
  ): Promise<boolean> {
    this.requireOperation();
    if (!this.container.running) return false;
    const generation = await this.physicalGeneration(deadlineMs);
    const result = await supervisedJson(
      this.container,
      "stop",
      { role, generation, deadlineMs, expectedToken: expectedId },
      deadlineMs,
      4096,
    );
    if (result !== true && result !== null)
      throw new Error("Managed stop outcome unknown");
    return result === true;
  }

  async roleLogs(
    role: ManagedRole,
    maxBytes: number,
    deadlineMs = this.roleDeadline(),
  ): Promise<RoleLogs> {
    return this.observeNative("roleLogs", async () => {
      if (!this.container.running)
        return {
          process_id: null,
          stdout: "",
          stderr: "",
          truncated: false,
          status: "not_running",
        };
      if (
        !Number.isSafeInteger(maxBytes) ||
        maxBytes < 1 ||
        maxBytes > DEFAULT_QUOTA_POLICY.workspace.maxOutputBytes
      )
        throw new TypeError("Invalid role log bound");
      const generation = await this.physicalGeneration(deadlineMs);
      const value = await supervisedJson(
        this.container,
        "logs",
        { role, generation, maxOutputBytes: maxBytes },
        deadlineMs,
        Math.ceil((maxBytes * 4) / 3) + 4096,
      );
      if (value === null)
        return {
          process_id: null,
          stdout: "",
          stderr: "",
          truncated: false,
          status: "not_running",
        };
      const logs = z
        .object({
          process_id: z.uuid().nullable(),
          stdout: z.string(),
          stderr: z.string(),
          truncated: z.boolean(),
          status: z.enum(["running", "exited", "unknown"]),
        })
        .parse(value);
      const stdout = fromBase64(logs.stdout),
        stderr = fromBase64(logs.stderr);
      if (stdout.length + stderr.length > maxBytes)
        throw new Error("Role log byte limit exceeded");
      return {
        ...logs,
        stdout: decodeBytes(stdout),
        stderr: decodeBytes(stderr),
      };
    });
  }

  /** One finite inactivity hold for an admitted foreground mutation. */
  async holdWork(token: string, deadlineMs: number): Promise<void> {
    if (this.requireOperation().token !== token)
      throw new Error("Stale work hold");
    if (
      !CORRELATION_PATTERN.test(token) ||
      !Number.isSafeInteger(deadlineMs) ||
      deadlineMs <= Date.now() ||
      deadlineMs >
        Date.now() + getRuntimeConfig(this.env).operations.checkpointTimeoutMs
    )
      throw new TypeError("Invalid ProjectSandbox work hold");
    // This transaction arbitrates ownership; provider work is outside it.
    await this.ctx.storage.transaction(async (storage) => {
      const current = await storage.get<WorkHold>(WORK_KEY);
      if (current && current.deadlineMs > Date.now()) {
        if (current.token !== token)
          throw new Error("ProjectSandbox work is already held");
        if (current.deadlineMs !== deadlineMs)
          throw new Error(
            "ProjectSandbox work deadline cannot change on retry",
          );
      }
      await storage.put(WORK_KEY, { token, deadlineMs });
      await storage.setAlarm(
        Math.min(deadlineMs, Date.now() + Math.floor(this.inactivityMs / 2)),
      );
    });
    await this.ensureCompute(deadlineMs);
  }

  async releaseWork(token: string): Promise<boolean> {
    if (this.requireOperation().token !== token) return false;
    return this.ctx.storage.transaction(async (storage) => {
      if ((await storage.get<WorkHold>(WORK_KEY))?.token !== token)
        return false;
      await storage.delete(WORK_KEY);
      await storage.deleteAlarm();
      return true;
    });
  }

  private async armWorkAlarm(): Promise<void> {
    await this.ctx.storage.transaction(async (storage) => {
      const hold = await storage.get<WorkHold>(WORK_KEY);
      if (!hold || hold.deadlineMs <= Date.now()) {
        await storage.delete(WORK_KEY);
        await storage.deleteAlarm();
        return;
      }
      await storage.setAlarm(
        Math.min(
          hold.deadlineMs,
          Date.now() + Math.floor(this.inactivityMs / 2),
        ),
      );
    });
  }

  async alarm(): Promise<void> {
    const hold = await this.ctx.storage.get<WorkHold>(WORK_KEY);
    if (hold && hold.deadlineMs > Date.now() && this.container.running) {
      let failure: unknown;
      let clearHold = false;
      try {
        clearHold =
          (await this.workspaceAdmission.current(hold.token)) === null;
        if (!clearHold)
          await nativeAdmissions.run(
            { token: hold.token, pending: new Set() },
            () => this.refreshWork(),
          );
        if (clearHold)
          failure = enrichError(
            new Error("project_keepalive_ownership_rejected"),
            { phase: "lease_keepalive_rejected" },
          );
      } catch (error) {
        clearHold = true;
        // perform() owns source capture. Link secondary cleanup to that origin.
        try {
          receiveNativeFailure(error);
        } catch (received) {
          failure = received;
        }
      }
      if (clearHold) {
        try {
          // Never clear a replacement hold published while refresh awaited.
          await this.ctx.storage.transaction(async (storage) => {
            if ((await storage.get<WorkHold>(WORK_KEY))?.token === hold.token)
              await storage.delete(WORK_KEY);
          });
        } catch (cleanup) {
          throw captureNativeOrigin(
            enrichError(
              new AggregateError(
                [
                  failure,
                  enrichError(cleanup, { phase: "lease_keepalive_cleanup" }),
                ],
                "project_keepalive_cleanup_failed",
                { cause: failure },
              ),
              getDiagnosticContext(failure) ?? {},
            ),
            this.env,
            this.ctx.id.name ?? "unknown",
            "lease_keepalive",
          );
        }
      }
    }
    // Expiry merely stops keepalive. It does not grant foreground admission.
    await this.armWorkAlarm();
  }

  async refreshWork(): Promise<void> {
    const admission = this.requireOperation();
    const hold = await this.ctx.storage.get<WorkHold>(WORK_KEY);
    if (
      hold?.token === admission.token &&
      hold.deadlineMs > Date.now() &&
      this.container.running
    )
      await this.container.setInactivityTimeout(this.inactivityMs);
  }

  /** Pre-quiescence veto: checkpointing must not erase evidence of active native work. */
  async idleComputeAvailable(intentId?: string): Promise<boolean> {
    // An existing receipt means inspection of an already-verified intent, never
    // a fresh destroy. Uncertainty must remain fenced and inspectable on replay.
    if (intentId && (await this.inspectIdleRetirement(intentId)) !== null)
      return true;
    const activity = this.physicalActivity;
    const hold = await this.ctx.storage.get<WorkHold>(WORK_KEY);
    return (
      !this.destroying &&
      !this.retirementUncertain &&
      this.nativeRequests === 0 &&
      this.nativeCalls === 0 &&
      activity === this.physicalActivity &&
      (!hold || hold.deadlineMs <= Date.now())
    );
  }

  /** Receipt inspection never wakes compute or repeats an uncertain destroy. */
  async inspectIdleRetirement(
    intentId: string,
  ): Promise<IdleRetirementOutcome | null> {
    if (!CORRELATION_PATTERN.test(intentId))
      throw new TypeError("Invalid retirement identity");
    const receipt =
      await this.ctx.storage.get<IdleRetirementReceipt>(IDLE_RETIREMENT_KEY);
    if (receipt?.intentId !== intentId) return null;
    if (receipt.status === "retired") return "retired";
    if (this.destroying || this.container.running) return "unknown";
    await this.ctx.storage.put(IDLE_RETIREMENT_KEY, {
      intentId,
      status: "retired",
    });
    this.retirementUncertain = false;
    return "retired";
  }

  /** Admission-controlled private retirement. Maintenance truth and physical fences must agree. */
  async retireIdleCompute(
    intentId: string,
  ): Promise<{ retirement: IdleRetirementOutcome }> {
    this.requireOperation();
    const previous = await this.inspectIdleRetirement(intentId);
    if (previous !== null) return { retirement: previous };
    if (!this.container.running) return { retirement: "cold" };
    const activity = this.physicalActivity;
    const projectId = this.ctx.id.name;
    if (!projectId) throw new Error("Project identity is missing");
    const hold = await this.ctx.storage.get<WorkHold>(WORK_KEY);
    const allowed =
      await this.env.PROJECT_MAINTENANCE.getByName(projectId).retirementAllowed(
        intentId,
      );
    if (
      !allowed ||
      this.destroying ||
      this.nativeRequests > 0 ||
      this.nativeCalls > 1 ||
      activity !== this.physicalActivity ||
      (hold && hold.deadlineMs > Date.now())
    )
      return { retirement: "busy" };
    // Publish the physical fence synchronously before storage or provider awaits.
    // No admitted source operation or private HTTP request can cross it.
    this.retirementUncertain = true;
    try {
      await this.ctx.storage.put(IDLE_RETIREMENT_KEY, {
        intentId,
        status: "requested",
      });
      await this.destroyCompute({
        purpose: "idle_retirement",
        correlationId: intentId,
      });
      await this.ctx.storage.put(IDLE_RETIREMENT_KEY, {
        intentId,
        status: "retired",
      });
      this.retirementUncertain = false;
      return { retirement: "retired" };
    } catch (cause) {
      let observed: IdleRetirementOutcome | null;
      try {
        observed = await this.inspectIdleRetirement(intentId);
      } catch (inspection) {
        throw new AggregateError(
          [
            cause,
            enrichError(inspection, { phase: "idle_retirement.inspection" }),
          ],
          "Idle retirement and inspection failed",
          { cause },
        );
      }
      captureNativeOrigin(
        enrichError(cause, {
          phase: "idle_retirement",
          reconciliation_status:
            observed === "retired" ? "retirement_confirmed" : "unknown",
        }),
        this.env,
        projectId,
        "idle_retirement",
      );
      return { retirement: observed ?? "unknown" };
    }
  }

  async destroyCompute(reason: ComputeDestruction): Promise<void> {
    if (reason?.purpose === "idle_retirement") this.requireOperation();
    if (
      !reason ||
      ![
        "owned_test_reset",
        "cleanup",
        "lease_recovery",
        "operator_retirement",
        "idle_retirement",
      ].includes(reason.purpose) ||
      !CORRELATION_PATTERN.test(reason.correlationId)
    )
      throw new TypeError("Invalid compute destruction attribution");
    if (this.destroying)
      throw new Error("ProjectSandbox destruction is in progress");
    const telemetry = requestTelemetry(
      this.env,
      undefined,
      reason.correlationId,
      undefined,
      this.ctx,
    );
    let outcome: "succeeded" | "unknown" = "unknown";
    this.destroying = true;
    this.generation++;
    this.setup = null;
    this.initialized = false;
    try {
      // Durable intent precedes the side effect; no source or credentials stored.
      const previous =
        await this.ctx.storage.get<ComputeDestructionReceipt>(DESTRUCTION_KEY);
      await this.ctx.storage.put(DESTRUCTION_KEY, {
        ...reason,
        requestedAtMs: Date.now(),
        continuity:
          reason.purpose === "idle_retirement"
            ? "verified_retirement"
            : "potentially_lost",
        continuityRisk:
          reason.purpose !== "idle_retirement" ||
          previous?.continuityRisk === true ||
          (previous !== undefined && previous.continuityRisk === undefined),
      });
      await this.container.destroy();
      await this.ctx.storage.delete(WORK_KEY);
      await this.ctx.storage.deleteAlarm();
      outcome = "succeeded";
    } finally {
      this.destroying = false;
      try {
        telemetry.info("workspace.compute_destroy", {
          purpose: reason.purpose,
          outcome,
        });
      } catch {
        // A reporting failure cannot replace physical outcome or leave a fence.
      }
    }
  }

  /** Existing explicit destruction attribution; never inspects or wakes disk. */
  async inspectDestruction(): Promise<ComputeDestructionReceipt | null> {
    return (
      (await this.ctx.storage.get<ComputeDestructionReceipt>(
        DESTRUCTION_KEY,
      )) ?? null
    );
  }
}
