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
import { MAX_FILE_BYTES } from "@vibeeasy/contracts";
import { z } from "zod";
import { boundedSnapshotStream } from "../development-db-snapshots/stream.js";
import {
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../development-source-backups/record.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { requestTelemetry } from "../observability.js";
import {
  ACCOUNT_WIRE_BYTES,
  ACCOUNTS_PATH,
} from "../project-accounts/protocol.js";
import { OperationDeadline } from "./deadlines.js";
import { LocalGitSource } from "./local-git.js";
import {
  type NativeAdmission,
  nativeAdmissions,
  settleNativeWork,
  trackNativeWork,
} from "./native-admission.js";
import { execNative, waitForNative } from "./native-exec.js";
import {
  atomicNativeWrite,
  internalPath,
  missingFile,
  nativeFiles,
  pinnedSource,
  readNativeFile,
} from "./native-files.js";
import {
  boundedBytes,
  type CommandInput,
  type CommandReply,
  DEV_SERVER_PORT,
  decodeBytes,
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
  validateCommand,
} from "./native-io.js";
import {
  commandReply,
  roleRecord,
  supervisedJson,
  withNativeDeadline,
} from "./native-process.js";
import { retainPreviewResponse } from "./preview-lifetime.js";
import { bridgePreviewWebSocket } from "./preview-websocket.js";
import { runCommand as runLocalCommand } from "./processes.js";
import { markProjectMutableActivity } from "./project-maintenance.js";
import {
  SOURCE_BACKUP_EXCLUSIONS,
  SOURCE_BACKUP_STORAGE,
  SourceBackupReceipts,
  SourceCaptureRejected,
} from "./source-backups.js";

export type ComputeDestruction = {
  purpose:
    | "owned_test_reset"
    | "cleanup"
    | "lease_recovery"
    | "operator_retirement"
    | "idle_retirement";
  correlationId: string;
};

type WorkHold = { token: string; deadlineMs: number };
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
  private previewSockets = 0;
  private previewRequests = 0;
  private physicalActivity = 0;
  private nativeCalls = 0;
  private retirementUncertain = false;
  private sourceBackupsValue: DirectoryBackup | null = null;
  private readonly sourceBackupReceipts: SourceBackupReceipts;
  private readonly settledSourceFailures = new WeakSet<object>();
  private readonly unknownSourceHelpers = new WeakSet<NativeAdmission>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sourceBackupReceipts = new SourceBackupReceipts(ctx.storage);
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

  /** The only mutation RPC. Admission stays held across every internal await. */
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
    const authority = () => this.env.PROJECT_COORDINATOR.getByName(projectId);
    const effectId = crypto.randomUUID();
    // Unknown commands and backup effects can outlive physical compute.
    const durable = operation === "runCommand" || operation === "backupSource";
    if (
      !(await authority().admitEffect(
        token,
        effectId,
        durable ? "durable" : "compute",
      ))
    )
      return { kind: "ownership_revoked" };
    const admission: NativeAdmission = { token, pending: new Set() };
    let settled = false;
    let failed = false;
    let preserveSource = false;
    let inspectSourceFailure = false;
    try {
      const result = await nativeAdmissions.run(admission, () => {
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
      settled = !failed;
      return result;
    } catch (error) {
      failed = true;
      // Retirement owns a persistent inspect-first fence. Storage/RPC failure
      // cannot authorize lease-recovery to issue a second destructive action.
      if (operation === "retireIdleCompute") preserveSource = true;
      if (operation === "backupSource" && typeof args[0] === "string") {
        // A provider rejection with no ready record is observable. Uncertain
        // helper cleanup/storage failures remain durable fenced effects.
        settled =
          (await this.sourceBackupReceipts.inspect(args[0]).catch(() => null))
            ?.status === "failed";
        preserveSource = settled;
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
      throw error;
    } finally {
      // Drain continuations even when a local deadline has already rejected.
      // RPC/session loss cannot free an admission behind this receiver.
      await settleNativeWork(admission);
      if (this.unknownSourceHelpers.has(admission)) preserveSource = false;
      else if (inspectSourceFailure) preserveSource = true;
      if (!durable || settled)
        await authority().settleEffect(
          token,
          effectId,
          failed && !preserveSource,
        );
      else await authority().durableReceiverSettled(token, effectId, failed);
    }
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

  /** Caller holds the Project lease and quiesces all controlled source writers. */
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
        await this.sourceBackupReceipts.retire(operationId, record, () =>
          withNativeDeadline(deadlineMs, (signal) =>
            this.sourceBackups.delete(record, { signal }),
          ),
        );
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
    if (!this.container.running) throw new Error("Source compute is cold");
    await this.localSource(deadlineMs).verify(expectedSha);
  }

  /** Passive durable inspection remains available after RPC loss or compute destruction. */
  inspectSourceBackup(operationId: string) {
    return this.sourceBackupReceipts.inspect(operationId);
  }

  private async forwardPort(
    request: Request,
    port: number,
    deadlineMs?: number,
    accountOrigin?: string,
  ): Promise<Response> {
    if (!this.container.running || this.destroying || this.retirementUncertain)
      return new Response("Preview unavailable", { status: 503 });
    this.physicalActivity++;
    this.previewRequests++;
    let released = false;
    let streaming = false;
    const release = () => {
      if (!released) {
        released = true;
        this.previewRequests--;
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
    headers.set(
      "host",
      accountOrigin ? new URL(accountOrigin).host : `localhost:${port}`,
    );
    if (accountOrigin)
      headers.set(
        "x-forwarded-proto",
        new URL(accountOrigin).protocol.slice(0, -1),
      );
    const url = new URL(request.url);
    url.protocol = "http:";
    // Native TCP capability fixes the destination. Fetch serializes Host from
    // the URL, so accounts preserve the signed host in the URL as well.
    url.host = accountOrigin
      ? new URL(accountOrigin).host
      : `localhost:${port}`;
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
      if (response.webSocket) {
        release();
        return response;
      }
      streaming = true;
      return retainPreviewResponse(response, release);
    } catch {
      return new Response("Application transport unavailable", { status: 503 });
    } finally {
      clearTimeout(timer);
      if (!streaming) release();
    }
  }

  async fetch(request: Request): Promise<Response> {
    const upgrade =
      request.headers.get("upgrade")?.toLowerCase() === "websocket";
    const quota = getQuotaPolicy(this.env).workspace;
    if (upgrade && this.previewSockets >= quota.maxPreviewConnections)
      return new Response("Preview connection limit", { status: 503 });
    this.physicalActivity++;
    this.previewRequests++;
    if (upgrade) this.previewSockets++;
    let requestReleased = false;
    let streaming = false;
    const releaseRequest = () => {
      if (!requestReleased) {
        requestReleased = true;
        this.previewRequests--;
      }
    };
    let released = false;
    const release = () => {
      if (!released && upgrade) {
        released = true;
        this.previewSockets--;
      }
    };
    try {
      if (this.retirementUncertain && this.container.running) {
        release();
        return new Response("Preview unavailable", { status: 503 });
      }
      if (this.container.running && !this.destroying) {
        const projectId = this.ctx.id.name;
        if (!projectId) throw new Error("Project identity is missing");
        await markProjectMutableActivity(this.env, projectId);
      }
      const response = await this.forwardPort(request, DEV_SERVER_PORT);
      if (response.webSocket) {
        releaseRequest();
        return bridgePreviewWebSocket(
          response,
          release,
          quota.maxPreviewFrameBytes,
        );
      }
      release();
      streaming = true;
      return retainPreviewResponse(response, releaseRequest);
    } catch (error) {
      release();
      throw error;
    } finally {
      if (!streaming) releaseRequest();
    }
  }

  /** Authenticated preview HEAD observation: no startup or durable activity mark. */
  async fetchPreviewObservation(request: Request): Promise<Response> {
    if (request.method !== "HEAD" || new URL(request.url).pathname !== "/")
      throw new TypeError("Invalid preview observation");
    return this.forwardPort(request, DEV_SERVER_PORT);
  }

  /** Lease-fenced fixed account endpoint. Never starts or replaces compute. */
  async fetchAccounts(
    request: Request,
    expectedRoleId: string,
    expectedGeneration: string,
    deadlineMs: number,
  ): Promise<Response> {
    this.requireOperation();
    return this.forwardAccounts(
      request,
      expectedRoleId,
      expectedGeneration,
      deadlineMs,
      false,
    );
  }

  async fetchAccountStatus(
    request: Request,
    expectedRoleId: string,
    expectedGeneration: string,
    deadlineMs: number,
  ): Promise<Response> {
    return this.forwardAccounts(
      request,
      expectedRoleId,
      expectedGeneration,
      deadlineMs,
      true,
    );
  }

  private async forwardAccounts(
    request: Request,
    expectedRoleId: string,
    expectedGeneration: string,
    deadlineMs: number,
    observation: boolean,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (
      request.method !== "POST" ||
      url.pathname !== ACCOUNTS_PATH ||
      url.search ||
      request.headers.has("cookie") ||
      request.headers.has("authorization")
    )
      throw new TypeError("Invalid account request");
    const role = await this.inspectRole("dev", deadlineMs);
    if (
      role?.state !== "running" ||
      role.id !== expectedRoleId ||
      role.generation !== expectedGeneration
    )
      return new Response(null, { status: 503 });
    const signal = AbortSignal.timeout(Math.max(1, deadlineMs - Date.now()));
    const body = await boundedBytes(request.body, ACCOUNT_WIRE_BYTES, signal);
    if (observation) {
      const envelope = JSON.parse(new TextDecoder().decode(body));
      if (
        envelope.operation !== "status" ||
        !envelope.body ||
        Object.keys(envelope.body).length !== 0
      )
        throw new TypeError("Invalid account observation");
    }
    if (!observation) {
      const projectId = this.ctx.id.name;
      if (!projectId) throw new Error("Project identity is missing");
      // Account writes change local D1 even when source SHA is unchanged. Persist
      // dirty activity before dispatch so retirement must checkpoint that pair.
      await markProjectMutableActivity(this.env, projectId);
    }
    const trusted = new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: new Uint8Array(body).buffer,
      redirect: "manual",
    });
    // Vite 1.57 constructs the Worker URL from Host + X-Forwarded-Proto.
    // Preserve signed origin while the physical destination remains fixed localhost.
    const response = await this.forwardPort(
      trusted,
      DEV_SERVER_PORT,
      deadlineMs,
      url.origin,
    );
    try {
      const bytes = await boundedBytes(
        response.body,
        ACCOUNT_WIRE_BYTES,
        signal,
      );
      return new Response(new Uint8Array(bytes).buffer, {
        status: response.status,
        headers: {
          "Content-Type": response.headers.get("Content-Type") ?? "",
          "Cache-Control": "no-store",
        },
      });
    } finally {
      void response.body?.cancel().catch(() => {});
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

  async inspectGeneration(deadlineMs: number): Promise<string | null> {
    if (!this.container.running || this.destroying) return null;
    return this.physicalGeneration(deadlineMs);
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
        nativeFiles(this.container),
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

  /** Physical availability only; source/dev-server readiness belongs to the IDE. */
  async ensureCompute(
    deadlineMs = Date.now() +
      getRuntimeConfig(this.env).operations.defaultOperationTimeoutMs,
  ): Promise<{ status: "available" }> {
    this.requireOperation();
    if (this.destroying)
      throw new Error("ProjectSandbox destruction is in progress");
    if (this.setup === null || (!this.container.running && this.initialized)) {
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

  async runCommand(input: CommandInput): Promise<CommandReply> {
    this.requireOperation();
    validateCommand(input);
    if (input.deadlineMs <= Date.now()) return { kind: "not_started" };
    await withNativeDeadline(input.deadlineMs, () =>
      this.ensureCompute(input.deadlineMs),
    );
    if (input.deadlineMs <= Date.now()) return { kind: "not_started" };
    const cleanupMs = Math.min(
      GROUP_CLEANUP_MS,
      Math.floor((input.deadlineMs - Date.now()) / 4),
    );
    const result = await supervisedJson(
      this.container,
      "foreground",
      {
        ...input,
        cleanupMs,
        token: crypto.randomUUID(),
      },
      input.deadlineMs,
      Math.ceil((input.maxOutputBytes * 4) / 3) + 4096,
    );
    return commandReply(result, input.maxOutputBytes);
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
      readNativeFile(nativeFiles(this.container), path, maxBytes, signal),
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
    const files = nativeFiles(this.container);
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
  }

  async startRole(role: ManagedRole, input: CommandInput): Promise<RoleRecord> {
    this.requireOperation();
    validateCommand(input);
    await withNativeDeadline(input.deadlineMs, () =>
      this.ensureCompute(input.deadlineMs),
    );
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
        process_id: z.uuid(),
        stdout: z.string(),
        stderr: z.string(),
        truncated: z.boolean(),
        status: z.enum(["running", "exited"]),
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
  }

  /** One finite hold for the authoritative Project-coordinated mutation. */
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
      try {
        await this.perform(hold.token, "refreshWork", []);
      } catch {
        // A stale alarm cannot renew a replacement's compute. Clear only its
        // own record; never remove a new hold published while this RPC awaited.
        await this.ctx.storage.transaction(async (storage) => {
          if ((await storage.get<WorkHold>(WORK_KEY))?.token === hold.token)
            await storage.delete(WORK_KEY);
        });
      }
    }
    // Expiry merely stops keepalive. It doesn't prove compute stopped, start
    // compute, destroy it, or grant a ProjectCoordinator mutation lease.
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

  /** Pre-quiescence veto: checkpointing must not erase evidence of active preview/work. */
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
      this.previewSockets === 0 &&
      this.previewRequests === 0 &&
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

  /** Lease-admitted private retirement. Maintenance truth and physical fences must agree. */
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
      this.previewSockets > 0 ||
      this.previewRequests > 0 ||
      this.nativeCalls > 1 ||
      activity !== this.physicalActivity ||
      (hold && hold.deadlineMs > Date.now())
    )
      return { retirement: "busy" };
    // Publish the physical fence synchronously before storage or provider awaits.
    // No admitted source operation or preview forwarding can cross it.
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
    } catch {
      const observed = await this.inspectIdleRetirement(intentId);
      return { retirement: observed ?? "unknown" };
    }
  }

  async destroyCompute(reason: ComputeDestruction): Promise<void> {
    if (
      reason?.purpose === "lease_recovery" ||
      reason?.purpose === "idle_retirement"
    )
      this.requireOperation();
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
    );
    let outcome: "succeeded" | "unknown" = "unknown";
    this.destroying = true;
    this.generation++;
    this.setup = null;
    this.initialized = false;
    try {
      // Durable intent precedes the side effect; no source or credentials stored.
      await this.ctx.storage.put(DESTRUCTION_KEY, {
        ...reason,
        requestedAtMs: Date.now(),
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

  /** A queued old recovery RPC cannot destroy a newly admitted generation. */
  async recycleCompute(identity: string): Promise<boolean> {
    const projectId = this.ctx.id.name;
    if (!projectId) throw new Error("Project identity is missing");
    const authority = () => this.env.PROJECT_COORDINATOR.getByName(projectId);
    if (!(await authority().admitRecycle(identity))) return false;
    await nativeAdmissions.run({ token: identity, pending: new Set() }, () =>
      this.destroyCompute({
        purpose: "lease_recovery",
        correlationId: identity,
      }),
    );
    // A failed/unknown destroy retains admission; a connectivity reset cannot
    // turn that request into proof of physical settlement.
    return authority().completeRecycle(identity);
  }
}
