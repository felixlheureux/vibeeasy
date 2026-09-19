import { ProcessExitedBeforeReadyError, ProcessSpawnFailedError, InvalidProcessCwdError } from "@cloudflare/sandbox";
import type { Sandbox } from "@cloudflare/sandbox";
import {
  BridgeError,
  ValidationError,
  ContainerExecutionError,
  type FenceRecord,
  type BridgeRuntimeResponse,
  type BridgeErrorResponse,
  type BridgeLogsResponse,
  type Env,
} from "./types.js";
import { GenerationFenceManager } from "./fence.js";
import { ContainerManager, type ContainerSandbox } from "./container.js";
import { PreviewProxyHandler } from "./proxy.js";
import { computeFingerprint } from "./fingerprint.js";
import { createPreviewToken, verifyAndExtractPreviewId } from "./tokens.js";

export class RequestRouter {
  private fenceManager: GenerationFenceManager;
  private containerManager: ContainerManager;
  private proxyHandler: PreviewProxyHandler;
  private env: Env;

  constructor(
    fenceManager: GenerationFenceManager,
    containerManager: ContainerManager,
    proxyHandler: PreviewProxyHandler,
    env: Env
  ) {
    this.fenceManager = fenceManager;
    this.containerManager = containerManager;
    this.proxyHandler = proxyHandler;
    this.env = env;
  }

  async handle(
    request: Request,
    sandboxDO: ContainerSandbox & Pick<Sandbox, "containerFetch">,
    logBuffer: string[]
  ): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 1. Preview Proxy: /p/:token/*
      if (path.startsWith("/p/")) {
        return await this.handleProxy(request, url, sandboxDO);
      }

      // 2. Control plane management API: /v1/previews/:preview_id/...
      const parts = path.split("/").filter(Boolean);
      if (parts.length < 3 || parts[0] !== "v1" || parts[1] !== "previews") {
        return new Response(JSON.stringify({ error: "not_found", code: "NOT_FOUND", message: "route not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const previewId = parts[2];
      const action = parts[3] || "";

      if (request.method === "GET" && !action) {
        return this.handleInspect(previewId);
      }

      if (request.method === "GET" && action === "logs") {
        return this.handleLogs(previewId, logBuffer);
      }

      if (request.method === "POST") {
        switch (action) {
          case "start":
            return await this.mutate(previewId, request, sandboxDO, logBuffer, "start");
          case "sync":
            return await this.mutate(previewId, request, sandboxDO, logBuffer, "sync");
          case "reset":
            return await this.mutate(previewId, request, sandboxDO, logBuffer, "reset");
          case "restart":
            return await this.mutate(previewId, request, sandboxDO, logBuffer, "restart");
          case "stop":
            return await this.mutate(previewId, request, sandboxDO, logBuffer, "stop");
          default:
            return new Response(
              JSON.stringify({ error: "unknown_action", code: "UNKNOWN_ACTION", message: `unknown action: ${action}` }),
              { status: 404, headers: { "Content-Type": "application/json" } }
            );
        }
      }

      return new Response(
        JSON.stringify({ error: "method_not_allowed", code: "METHOD_NOT_ALLOWED", message: "method not allowed" }),
        { status: 405, headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      return this.formatErrorResponse(err);
    }
  }

  private handleInspect(previewId: string): Response {
    const fence = this.fenceManager.getFence(previewId);
    if (!fence) {
      const resp: BridgeRuntimeResponse = {
        preview_id: previewId,
        status: "pending",
        accepted_generation: 0,
      };
      return new Response(JSON.stringify(resp), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const resp: BridgeRuntimeResponse = {
      preview_id: fence.preview_id,
      status: fence.status,
      url: fence.url || undefined,
      current_revision_id: fence.current_revision_id || undefined,
      accepted_generation: fence.accepted_generation,
      error_code: fence.error_code || undefined,
      error_message: fence.error_message || undefined,
      updated_at: fence.updated_at,
    };
    return new Response(JSON.stringify(resp), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  private handleLogs(previewId: string, logBuffer: string[]): Response {
    const resp: BridgeLogsResponse = {
      preview_id: previewId,
      logs: logBuffer,
    };
    return new Response(JSON.stringify(resp), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Serialize container side effects, including duplicate same-generation requests.
  // SQLite remains authoritative across eviction; the queue only prevents live overlap.
  private mutationTail: Promise<unknown> = Promise.resolve();

  private mutate(previewId: string, request: Request, sandbox: ContainerSandbox,
    logs: string[], command: string): Promise<Response> {
    const result = this.mutationTail.then(() => this.executeMutation(previewId, request, sandbox, logs, command));
    this.mutationTail = result.catch(() => {});
    return result;
  }

  private async executeMutation(previewId: string, request: Request, sandbox: ContainerSandbox,
    logs: string[], command: string): Promise<Response> {
    const body = request.headers.get("Content-Type")?.includes("application/json") ||
      command === "stop" || command === "restart"
      ? await request.clone().json().catch(() => ({})) as { generation?: number } : {};
    const gen = body.generation ?? Number(request.headers.get("X-Preview-Generation"));
    if (!Number.isSafeInteger(gen) || gen < 1) throw new ValidationError("positive generation required");
    const prior = this.fenceManager.getFence(previewId);
    const revision = request.headers.get("X-Revision-ID") || request.headers.get("X-Target-Revision-ID") ||
      (command === "restart" ? prior?.current_revision_id : "") || "";
    if (command !== "stop" && !/^[a-zA-Z0-9_-]+$/.test(revision)) {
      throw new ValidationError("valid revision required");
    }
    const digest = request.headers.get("X-Snapshot-Digest") || "";
    const fingerprint = computeFingerprint(command, command === "stop" ? {} :
      command === "restart" ? { revisionId: revision } : { revisionId: revision, digest });
    const secret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const token = await createPreviewToken(previewId, secret);
    const evaluated = this.fenceManager.evaluateFence(previewId, gen, command, fingerprint, token);
    if (evaluated.action === "idempotent_replay") return this.formatSuccessResponse(evaluated.fence);
    if (evaluated.action === "terminal_failed") return this.formatStoredErrorResponse(evaluated.fence);
    const current = () => this.fenceManager.assertCurrent(previewId, gen, fingerprint);
    const previewUrl = evaluated.fence.url || `${new URL(request.url).origin}/p/${evaluated.fence.preview_token}`;
    try {
      if (command === "stop") {
        await this.containerManager.stopProcess(sandbox, current().dev_process_id);
        return this.formatSuccessResponse(this.fenceManager.markApplied(
          previewId, gen, fingerprint, evaluated.fence.current_revision_id, null, previewUrl, "stopped"));
      }
      // Only a launch checkpoint from this command can be resumed. A previous
      // generation's process must not turn restart/reset into a no-op.
      const saved = evaluated.fence;
      if (evaluated.action === "reconcile_and_finish" && saved.dev_process_revision_id === revision &&
          saved.dev_process_id && saved.dev_process_generation === gen) {
        const processId = saved.dev_process_id;
        const proc = await sandbox.getProcess(processId);
        current();
        if (proc) {
          await this.containerManager.waitForReady(proc);
          return this.formatSuccessResponse(this.fenceManager.markApplied(
            previewId, gen, fingerprint, revision, saved.dev_process_id, previewUrl));
        }
      }
      if (command !== "restart" || request.headers.get("Content-Type") === "application/gzip") {
        const archive = new Uint8Array(await request.arrayBuffer());
        current();
        await this.containerManager.unpackRevision(sandbox, revision, archive);
        current();
        await this.containerManager.validateLockfile(sandbox, revision);
        current();
        await this.containerManager.installDependencies(sandbox, revision);
        current();
      }
      // Stop the previous launch before replacing it.
      const oldId = current().dev_process_id;
      if (oldId) {
        await this.containerManager.stopProcess(sandbox, oldId);
        current();
        this.fenceManager.updateDevProcess(previewId, gen, fingerprint, null, null);
      }
      if (command === "reset") {
        await this.containerManager.wipeDisposableData(sandbox);
        current();
      }
      const { processId } = await this.containerManager.startDevServer(sandbox, revision, (pid) => {
        this.fenceManager.updateDevProcess(previewId, gen, fingerprint, pid, revision);
      }, `/p/${evaluated.fence.preview_token}/`);
      logs.push(`[sandbox] ${command} revision=${revision} pid=${processId}`);
      if (logs.length > 200) logs.splice(0, logs.length - 200);
      return this.formatSuccessResponse(this.fenceManager.markApplied(
        previewId, gen, fingerprint, revision, processId, previewUrl));
    } catch (err) {
      current();
      if (err instanceof ProcessExitedBeforeReadyError || err instanceof ProcessSpawnFailedError || err instanceof InvalidProcessCwdError || err instanceof ValidationError ||
          (err instanceof ContainerExecutionError && err.code === "ARCHIVE_EXTRACTION_FAILED")) {
        const code = err instanceof BridgeError ? err.code : "INVALID_PREVIEW_COMMAND";
        this.fenceManager.markFailed(previewId, gen, fingerprint, code, err.message);
        throw new BridgeError(422, code, err.message);
      }
      // Unknown SDK/transport failures can occur after a side effect. Keep the
      // launch checkpoint for the next identical command to reconcile.
      throw new BridgeError(503, "PREVIEW_NEEDS_RECONCILIATION", "preview execution interrupted; retry the same command");
    }
  }

  private async handleProxy(
    request: Request,
    url: URL,
    sandboxDO: ContainerSandbox & Pick<Sandbox, "containerFetch">
  ): Promise<Response> {
    // Path: /p/:token/*
    const segments = url.pathname.slice(3).split("/");
    const token = segments[0];
    const subpath = "/" + segments.slice(1).join("/");

    const secret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const previewId = await verifyAndExtractPreviewId(token, secret);
    if (!previewId) {
      return new Response("Invalid or unauthorized preview token", {
        status: 404,
        headers: { "Content-Type": "text/plain" },
      });
    }

    const fence = this.fenceManager.getFence(previewId);
    if (!fence) {
      return new Response("Preview session not found", {
        status: 404,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return await this.proxyHandler.handleProxyRequest(sandboxDO, fence, request, subpath);
  }

  private formatSuccessResponse(fence: FenceRecord): Response {
    const resp: BridgeRuntimeResponse = {
      preview_id: fence.preview_id,
      status: fence.status,
      url: fence.url || undefined,
      current_revision_id: fence.current_revision_id || undefined,
      accepted_generation: fence.accepted_generation,
      error_code: fence.error_code || undefined,
      error_message: fence.error_message || undefined,
      updated_at: fence.updated_at,
    };
    return new Response(JSON.stringify(resp), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  private formatStoredErrorResponse(fence: FenceRecord): Response {
    const errResp: BridgeErrorResponse = {
      error: "terminal_failure",
      code: fence.error_code || "RUNTIME_ERROR",
      message: fence.error_message || "previous command failed terminally",
      accepted_generation: fence.accepted_generation,
    };
    return new Response(JSON.stringify(errResp), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    });
  }

  private formatErrorResponse(err: any): Response {
    if (err instanceof BridgeError) {
      const errResp: BridgeErrorResponse = {
        error: err.code.toLowerCase(),
        code: err.code,
        message: err.message,
        accepted_generation: (err as any).acceptedGeneration,
      };
      return new Response(JSON.stringify(errResp), {
        status: err.statusCode,
        headers: { "Content-Type": "application/json" },
      });
    }

    const errResp: BridgeErrorResponse = {
      error: "internal_error",
      code: "INTERNAL_ERROR",
      message: err.message || String(err),
    };
    return new Response(JSON.stringify(errResp), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
