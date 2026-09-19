import {
  BridgeError,
  type BridgeRuntimeResponse,
  type BridgeErrorResponse,
  type BridgeLogsResponse,
  type Env,
} from "./types.js";
import { GenerationFenceManager } from "./fence.js";
import { ContainerManager } from "./container.js";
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
    sandboxDO: any,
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
            return await this.handleStart(previewId, request, url, sandboxDO, logBuffer);
          case "sync":
            return await this.handleSync(previewId, request, sandboxDO, logBuffer);
          case "reset":
            return await this.handleReset(previewId, request, sandboxDO, logBuffer);
          case "restart":
            return await this.handleRestart(previewId, request, sandboxDO, logBuffer);
          case "stop":
            return await this.handleStop(previewId, request, sandboxDO, logBuffer);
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

  private async handleStart(
    previewId: string,
    request: Request,
    url: URL,
    sandboxDO: any,
    logBuffer: string[]
  ): Promise<Response> {
    const gen = parseInt(request.headers.get("X-Preview-Generation") || "0", 10);
    const revisionId = request.headers.get("X-Revision-ID") || "";
    const digest = request.headers.get("X-Snapshot-Digest") || "";

    const fingerprint = computeFingerprint("start", { revisionId, digest });
    const signingSecret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const initialToken = await createPreviewToken(previewId, signingSecret);

    const evalResult = this.fenceManager.evaluateFence(
      previewId,
      gen,
      "start",
      fingerprint,
      initialToken
    );

    if (evalResult.action === "idempotent_replay") {
      return this.formatSuccessResponse(evalResult.fence);
    }
    if (evalResult.action === "terminal_failed") {
      return this.formatStoredErrorResponse(evalResult.fence);
    }

    try {
      const tarBytes = new Uint8Array(await request.arrayBuffer());

      // 1. Unpack snapshot into isolated revision directory
      await this.containerManager.unpackRevision(sandboxDO, revisionId, tarBytes);

      // 2. Strict lockfile validation
      await this.containerManager.validateLockfile(sandboxDO, revisionId);

      // 3. Install dependencies in revision directory
      await this.containerManager.installDependencies(sandboxDO, revisionId);

      // 4. Stop existing dev process if one was recorded in SQLite
      if (evalResult.fence.dev_process_id) {
        await this.containerManager.stopProcess(sandboxDO, evalResult.fence.dev_process_id);
      }

      // 5. Start dev server and probe health
      const { processId } = await this.containerManager.startDevServer(sandboxDO, revisionId);
      logBuffer.push(`[sandbox] dev server started for ${previewId} rev=${revisionId} pid=${processId}`);

      // 6. Build preview URL
      const host = request.headers.get("Host") || url.host;
      const proto = request.headers.get("X-Forwarded-Proto") || "https";
      const previewUrl = `${proto}://${host}/p/${evalResult.fence.preview_token}`;

      // 7. Mark applied in SQLite
      const updatedFence = this.fenceManager.markApplied(
        previewId,
        revisionId,
        processId,
        previewUrl,
        "ready"
      );

      return this.formatSuccessResponse(updatedFence);
    } catch (err: any) {
      const code = err.code || "RUNTIME_START_FAILED";
      const msg = err.message || "failed to start sandbox preview";
      this.fenceManager.markFailed(previewId, code, msg);
      throw err;
    }
  }

  private async handleSync(
    previewId: string,
    request: Request,
    sandboxDO: any,
    logBuffer: string[]
  ): Promise<Response> {
    const gen = parseInt(request.headers.get("X-Preview-Generation") || "0", 10);
    const targetRevId = request.headers.get("X-Target-Revision-ID") || "";
    const digest = request.headers.get("X-Snapshot-Digest") || "";

    const fingerprint = computeFingerprint("sync", { revisionId: targetRevId, digest });
    const signingSecret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const initialToken = await createPreviewToken(previewId, signingSecret);

    const evalResult = this.fenceManager.evaluateFence(
      previewId,
      gen,
      "sync",
      fingerprint,
      initialToken
    );

    if (evalResult.action === "idempotent_replay") {
      return this.formatSuccessResponse(evalResult.fence);
    }
    if (evalResult.action === "terminal_failed") {
      return this.formatStoredErrorResponse(evalResult.fence);
    }

    try {
      const tarBytes = new Uint8Array(await request.arrayBuffer());

      // Materialize new revision in isolated directory
      await this.containerManager.unpackRevision(sandboxDO, targetRevId, tarBytes);
      await this.containerManager.validateLockfile(sandboxDO, targetRevId);
      await this.containerManager.installDependencies(sandboxDO, targetRevId);

      // Stop old dev process
      if (evalResult.fence.dev_process_id) {
        await this.containerManager.stopProcess(sandboxDO, evalResult.fence.dev_process_id);
      }

      // Launch new dev server in target revision directory
      const { processId } = await this.containerManager.startDevServer(sandboxDO, targetRevId);
      logBuffer.push(`[sandbox] synced to revision ${targetRevId} pid=${processId}`);

      const updatedFence = this.fenceManager.markApplied(
        previewId,
        targetRevId,
        processId,
        evalResult.fence.url,
        "ready"
      );

      return this.formatSuccessResponse(updatedFence);
    } catch (err: any) {
      const code = err.code || "SYNC_FAILED";
      const msg = err.message || "failed to sync preview revision";
      this.fenceManager.markFailed(previewId, code, msg);
      throw err;
    }
  }

  private async handleReset(
    previewId: string,
    request: Request,
    sandboxDO: any,
    logBuffer: string[]
  ): Promise<Response> {
    const gen = parseInt(request.headers.get("X-Preview-Generation") || "0", 10);
    const targetRevId = request.headers.get("X-Target-Revision-ID") || "";
    const digest = request.headers.get("X-Snapshot-Digest") || "";

    const fingerprint = computeFingerprint("reset", { revisionId: targetRevId, digest });
    const signingSecret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const initialToken = await createPreviewToken(previewId, signingSecret);

    const evalResult = this.fenceManager.evaluateFence(
      previewId,
      gen,
      "reset",
      fingerprint,
      initialToken
    );

    if (evalResult.action === "idempotent_replay") {
      return this.formatSuccessResponse(evalResult.fence);
    }
    if (evalResult.action === "terminal_failed") {
      return this.formatStoredErrorResponse(evalResult.fence);
    }

    try {
      // 1. Stop existing process
      if (evalResult.fence.dev_process_id) {
        await this.containerManager.stopProcess(sandboxDO, evalResult.fence.dev_process_id);
      }

      // 2. Wipe disposable local database state
      await this.containerManager.wipeDisposableData(sandboxDO);

      // 3. If new snapshot bytes are attached, unpack them; otherwise reuse target directory
      const revisionToRun = targetRevId || evalResult.fence.current_revision_id || "";
      if (request.body) {
        const tarBytes = new Uint8Array(await request.arrayBuffer());
        if (tarBytes.length > 0) {
          await this.containerManager.unpackRevision(sandboxDO, revisionToRun, tarBytes);
          await this.containerManager.validateLockfile(sandboxDO, revisionToRun);
          await this.containerManager.installDependencies(sandboxDO, revisionToRun);
        }
      }

      // 4. Relaunch dev server
      const { processId } = await this.containerManager.startDevServer(sandboxDO, revisionToRun);
      logBuffer.push(`[sandbox] reset completed, wiped .data/, restarted dev server pid=${processId}`);

      const updatedFence = this.fenceManager.markApplied(
        previewId,
        revisionToRun,
        processId,
        evalResult.fence.url,
        "ready"
      );

      return this.formatSuccessResponse(updatedFence);
    } catch (err: any) {
      const code = err.code || "RESET_FAILED";
      const msg = err.message || "failed to reset preview";
      this.fenceManager.markFailed(previewId, code, msg);
      throw err;
    }
  }

  private async handleRestart(
    previewId: string,
    request: Request,
    sandboxDO: any,
    logBuffer: string[]
  ): Promise<Response> {
    const body = (await request.json().catch(() => ({}))) as any;
    const gen = body.generation || parseInt(request.headers.get("X-Preview-Generation") || "0", 10);

    const fence = this.fenceManager.getFence(previewId);
    const activeRev = fence?.current_revision_id || "";
    const fingerprint = computeFingerprint("restart", { revisionId: activeRev });
    const signingSecret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const initialToken = await createPreviewToken(previewId, signingSecret);

    const evalResult = this.fenceManager.evaluateFence(
      previewId,
      gen,
      "restart",
      fingerprint,
      initialToken
    );

    if (evalResult.action === "idempotent_replay") {
      return this.formatSuccessResponse(evalResult.fence);
    }
    if (evalResult.action === "terminal_failed") {
      return this.formatStoredErrorResponse(evalResult.fence);
    }

    try {
      // Recycle process: stop existing process
      if (evalResult.fence.dev_process_id) {
        await this.containerManager.stopProcess(sandboxDO, evalResult.fence.dev_process_id);
      }

      // Relaunch strictly using current durable revision directory
      const revToStart = evalResult.fence.current_revision_id;
      if (!revToStart) {
        throw new Error("cannot restart preview with no active revision");
      }

      const { processId } = await this.containerManager.startDevServer(sandboxDO, revToStart);
      logBuffer.push(`[sandbox] restarted dev process pid=${processId}`);

      const updatedFence = this.fenceManager.markApplied(
        previewId,
        revToStart,
        processId,
        evalResult.fence.url,
        "ready"
      );

      return this.formatSuccessResponse(updatedFence);
    } catch (err: any) {
      const code = err.code || "RESTART_FAILED";
      const msg = err.message || "failed to restart preview";
      this.fenceManager.markFailed(previewId, code, msg);
      throw err;
    }
  }

  private async handleStop(
    previewId: string,
    request: Request,
    sandboxDO: any,
    logBuffer: string[]
  ): Promise<Response> {
    const body = (await request.json().catch(() => ({}))) as any;
    const gen = body.generation || parseInt(request.headers.get("X-Preview-Generation") || "0", 10);

    const fingerprint = computeFingerprint("stop", {});
    const signingSecret = this.env.PREVIEW_SIGNING_SECRET || this.env.BRIDGE_AUTH_TOKEN || "test-secret";
    const initialToken = await createPreviewToken(previewId, signingSecret);

    const evalResult = this.fenceManager.evaluateFence(
      previewId,
      gen,
      "stop",
      fingerprint,
      initialToken
    );

    if (evalResult.action === "idempotent_replay") {
      return this.formatSuccessResponse(evalResult.fence);
    }
    if (evalResult.action === "terminal_failed") {
      return this.formatStoredErrorResponse(evalResult.fence);
    }

    try {
      if (evalResult.fence.dev_process_id) {
        await this.containerManager.stopProcess(sandboxDO, evalResult.fence.dev_process_id);
      }

      logBuffer.push(`[sandbox] stopped preview compute for ${previewId}`);

      const updatedFence = this.fenceManager.markApplied(
        previewId,
        evalResult.fence.current_revision_id,
        null,
        evalResult.fence.url,
        "stopped"
      );

      return this.formatSuccessResponse(updatedFence);
    } catch (err: any) {
      const code = err.code || "STOP_FAILED";
      const msg = err.message || "failed to stop preview";
      this.fenceManager.markFailed(previewId, code, msg);
      throw err;
    }
  }

  private async handleProxy(
    request: Request,
    url: URL,
    sandboxDO: any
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

  private formatSuccessResponse(fence: any): Response {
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

  private formatStoredErrorResponse(fence: any): Response {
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
