import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import {
  type CodeDiagnosticsResult,
  CodeDiagnosticsResultSchema,
  type CodeLocationsResult,
  CodeLocationsResultSchema,
  type CodeOutlineResult,
  CodeOutlineResultSchema,
  MAX_CODE_DIAGNOSTIC_FILES,
  MAX_CODE_DIAGNOSTIC_MESSAGE,
  MAX_CODE_DIAGNOSTICS,
  MAX_CODE_LOCATIONS,
  MAX_FILE_BYTES,
  MAX_OUTLINE_NAME_LENGTH,
  MAX_OUTLINE_SYMBOLS,
} from "@vibeeasy/contracts";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { CodeIntelligenceRuntime } from "../ide/code-intelligence.js";
import type { DevelopmentDbRecovery, WorkspaceSource } from "../ide/runtime.js";
import { resolveWorkspacePath } from "./files.js";
import { PROJECT_DIR } from "./processes.js";
import { getSandboxInstance, type SandboxInstance } from "./runtime.js";
import { WorkspaceManager } from "./workspace.js";

const SEMANTIC_SCRIPT = "/opt/vibeeasy-code-intelligence/outline-server.mjs";
const SEMANTIC_PORT = 5174;
const MAX_SEMANTIC_RESPONSE_BYTES =
  Math.max(
    MAX_OUTLINE_SYMBOLS * (MAX_OUTLINE_NAME_LENGTH * 8 + 256),
    MAX_CODE_LOCATIONS * 2048,
    MAX_CODE_DIAGNOSTICS * (MAX_CODE_DIAGNOSTIC_MESSAGE * 4 + 512),
  ) + 4096;
const SAFE_SEMANTIC_FAILURES = new Set([
  "project_load_timeout",
  "project_not_ready",
  "tsserver_request_failed",
  "tsserver_reload_timeout",
  "tsserver_project_info_timeout",
  "tsserver_other_timeout",
  "semantic_request_timeout",
  "language_server_initialize_timeout",
  "typescript_version_timeout",
  "language_server_stopped",
  "language_server_request_failed",
  "semantic_sync_failed",
  "workspace_typescript_changed",
  "workspace_typescript_version_mismatch",
  "stale_source_generation",
]);

async function boundedJson(response: Response): Promise<unknown> {
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_SEMANTIC_RESPONSE_BYTES) {
    throw new Error("semantic_response_too_large");
  }
  if (!response.body) throw new Error("semantic_response_missing");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_SEMANTIC_RESPONSE_BYTES) {
        throw new Error("semantic_response_too_large");
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function semanticQueryFailure(response: Response): Promise<Error> {
  let category = "unknown";
  try {
    const payload = await boundedJson(response);
    if (
      payload &&
      typeof payload === "object" &&
      "category" in payload &&
      typeof payload.category === "string" &&
      SAFE_SEMANTIC_FAILURES.has(payload.category)
    ) {
      category = payload.category;
    }
  } catch {
    // Provider response is untrusted and may not contain bounded JSON.
  }
  return new Error(`semantic_query_${category}`);
}

/** One semantic sidecar per physical Project Sandbox generation. */
export class CloudflareCodeIntelligenceRuntime
  implements CodeIntelligenceRuntime
{
  private readonly workspace: WorkspaceManager;
  constructor(
    private readonly env: Env,
    private readonly sandboxForProject: (
      env: Env,
      projectId: string,
    ) => SandboxInstance = getSandboxInstance,
    workspace?: WorkspaceManager,
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "workspace" | "operations"
    > = DEFAULT_RUNTIME_CONFIG,
    private readonly observationPolicy: QuotaPolicy["observation"] = DEFAULT_QUOTA_POLICY.observation,
    private readonly developmentDbRecovery?: DevelopmentDbRecovery,
  ) {
    this.workspace = workspace ?? new WorkspaceManager(runtimeConfig);
  }

  private restore(projectId: string) {
    return this.developmentDbRecovery
      ? (remoteSha: string) =>
          this.developmentDbRecovery?.restore(projectId, remoteSha) ??
          Promise.resolve()
      : undefined;
  }

  private async call(
    sandbox: SandboxInstance,
    pathname: string,
    input?: {
      path?: string;
      line?: number;
      character?: number;
      scope?: "changed" | "workspace";
      source_generation?: number;
      limit?: number;
    },
  ): Promise<Response> {
    return sandbox.fetch(
      new Request(`http://localhost:${SEMANTIC_PORT}${pathname}`, {
        method: input === undefined ? "GET" : "POST",
        headers: {
          "content-type": "application/json",
          "cf-container-target-port": String(SEMANTIC_PORT),
          "x-vibeeasy-sandbox-port": String(SEMANTIC_PORT),
        },
        body: input === undefined ? undefined : JSON.stringify(input),
      }),
    );
  }

  private async existing(sandbox: SandboxInstance) {
    const processes = await sandbox.listProcesses();
    return processes.find(
      (process) =>
        process.state === "running" &&
        process.cwd === PROJECT_DIR &&
        process.command?.[0] === "node" &&
        process.command?.[1] === SEMANTIC_SCRIPT &&
        typeof process.command?.[2] === "string",
    );
  }

  private async healthy(
    sandbox: SandboxInstance,
    generation: string,
  ): Promise<boolean> {
    try {
      const response = await this.call(sandbox, "/health");
      if (!response.ok) return false;
      const payload = await boundedJson(response);
      return (
        typeof payload === "object" &&
        payload !== null &&
        (payload as Record<string, unknown>).generation === generation &&
        (payload as Record<string, unknown>).ready === true &&
        (payload as Record<string, unknown>).source === "workspace"
      );
    } catch {
      return false;
    }
  }

  private async ready(sandbox: SandboxInstance): Promise<void> {
    const settings = [
      SEMANTIC_PORT,
      this.runtimeConfig.workspace.semanticReadyTimeoutMs,
      Math.min(MAX_OUTLINE_SYMBOLS, this.observationPolicy.maxCodeOutlineItems),
      MAX_OUTLINE_NAME_LENGTH,
      MAX_FILE_BYTES,
      Math.min(MAX_CODE_LOCATIONS, this.observationPolicy.maxCodeReferences),
      Math.min(MAX_CODE_DIAGNOSTICS, this.observationPolicy.maxCodeDiagnostics),
      MAX_CODE_DIAGNOSTIC_MESSAGE,
      MAX_CODE_DIAGNOSTIC_FILES,
      this.observationPolicy.maxCodeOutlineDepth,
      this.observationPolicy.maxCodeOutlineTextBytes,
      this.observationPolicy.maxCodeDiagnosticTextBytes,
    ].map(String);
    const process = await this.existing(sandbox);
    if (
      process &&
      process.command.slice(3).join("\0") === settings.join("\0") &&
      (await this.healthy(sandbox, process.command[2] as string))
    )
      return;
    if (process) {
      await (await sandbox.getProcess(process.id))?.kill().catch(() => {});
    }
    const generation = crypto.randomUUID();
    const handle = await sandbox.exec(
      ["node", SEMANTIC_SCRIPT, generation, ...settings],
      { cwd: PROJECT_DIR },
    );
    try {
      await handle.waitForPort(SEMANTIC_PORT, {
        timeout: this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        mode: "http",
        status: { min: 200, max: 499 },
      });
      if (!(await this.healthy(sandbox, generation)))
        throw new Error("semantic_sidecar_unready");
    } catch (error) {
      let startupCategory = "unknown";
      if (
        error instanceof Error &&
        error.name === "ProcessExitedBeforeReadyError"
      ) {
        try {
          const output = await handle.output({
            encoding: "utf8",
            maxBytes: 4096,
            timeout: 1000,
          });
          const stderr = output.stderr;
          startupCategory = /ERR_MODULE_NOT_FOUND|Cannot find module/.test(
            stderr,
          )
            ? "module_missing"
            : /EADDRINUSE/.test(stderr)
              ? "port_in_use"
              : /ENOMEM|out of memory/i.test(stderr)
                ? "memory"
                : /SyntaxError/.test(stderr)
                  ? "syntax"
                  : stderr.trim()
                    ? "other_stderr"
                    : "no_stderr";
        } catch {
          startupCategory = "output_unavailable";
        }
      }
      await handle.kill().catch(() => {});
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error(`semantic_sidecar_startup_${startupCategory}`, {
          cause: error,
        }),
      });
    }
  }

  async outline(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    sourceGeneration: number,
  ): Promise<CodeOutlineResult> {
    // Path validation happens before provider access; realpath confinement is repeated inside the container.
    const resolved = resolveWorkspacePath(path);
    if (
      path.startsWith("/") ||
      !resolved.startsWith(`${PROJECT_DIR}/`) ||
      !/\.(tsx?|jsx?)$/.test(resolved) ||
      !Number.isSafeInteger(sourceGeneration) ||
      sourceGeneration < 0
    ) {
      throw new VibeEasyError("request.validation_failed");
    }
    const sandbox = this.sandboxForProject(this.env, projectId);
    try {
      await this.workspace.prepare(sandbox, source, {
        dependencies: true,
        restoreDevelopmentDb: this.restore(projectId),
      });
      await this.ready(sandbox);
      const response = await this.call(sandbox, "/outline", {
        path,
        source_generation: sourceGeneration,
      });
      if (response.status === 400)
        throw new VibeEasyError("request.validation_failed");
      if (!response.ok) throw await semanticQueryFailure(response);
      const payload = await boundedJson(response);
      const parsed = CodeOutlineResultSchema.safeParse(payload);
      if (
        !parsed.success ||
        parsed.data.path !== resolved.slice(PROJECT_DIR.length + 1)
      ) {
        throw new Error("semantic_result_invalid");
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw new VibeEasyError("workspace.unavailable", { cause: error });
    }
  }

  async diagnostics(
    projectId: string,
    source: WorkspaceSource,
    scope: "changed" | "workspace",
    sourceGeneration: number,
    limit: number,
  ): Promise<CodeDiagnosticsResult> {
    if (
      (scope !== "changed" && scope !== "workspace") ||
      !Number.isSafeInteger(sourceGeneration) ||
      sourceGeneration < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > MAX_CODE_DIAGNOSTICS
    )
      throw new VibeEasyError("request.validation_failed");
    const sandbox = this.sandboxForProject(this.env, projectId);
    try {
      await this.workspace.prepare(sandbox, source, {
        dependencies: true,
        restoreDevelopmentDb: this.restore(projectId),
      });
      await this.ready(sandbox);
      const response = await this.call(sandbox, "/diagnostics", {
        scope,
        source_generation: sourceGeneration,
        limit: Math.min(limit, this.observationPolicy.maxCodeDiagnostics),
      });
      if (!response.ok) throw await semanticQueryFailure(response);
      const parsed = CodeDiagnosticsResultSchema.safeParse(
        await boundedJson(response),
      );
      if (
        !parsed.success ||
        parsed.data.scope !== scope ||
        parsed.data.source_generation !== sourceGeneration ||
        parsed.data.diagnostics.some((item) => {
          try {
            return (
              item.path.startsWith("/") ||
              item.path.split("/").includes("node_modules") ||
              resolveWorkspacePath(item.path) !== `${PROJECT_DIR}/${item.path}`
            );
          } catch {
            return true;
          }
        })
      )
        throw new Error("semantic_diagnostics_invalid");
      return parsed.data;
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw new VibeEasyError("workspace.unavailable", { cause: error });
    }
  }

  async definition(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
    sourceGeneration: number,
  ): Promise<CodeLocationsResult> {
    return this.locations(
      "definition",
      projectId,
      source,
      path,
      line,
      character,
      sourceGeneration,
    );
  }

  async references(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
    sourceGeneration: number,
  ): Promise<CodeLocationsResult> {
    return this.locations(
      "references",
      projectId,
      source,
      path,
      line,
      character,
      sourceGeneration,
    );
  }

  private async locations(
    kind: "definition" | "references",
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
    sourceGeneration: number,
  ): Promise<CodeLocationsResult> {
    const resolved = resolveWorkspacePath(path);
    if (
      path.startsWith("/") ||
      !resolved.startsWith(`${PROJECT_DIR}/`) ||
      !/\.(tsx?|jsx?)$/.test(resolved) ||
      !Number.isSafeInteger(line) ||
      line < 1 ||
      !Number.isSafeInteger(character) ||
      character < 1 ||
      !Number.isSafeInteger(sourceGeneration) ||
      sourceGeneration < 0
    )
      throw new VibeEasyError("request.validation_failed");
    const sandbox = this.sandboxForProject(this.env, projectId);
    try {
      await this.workspace.prepare(sandbox, source, {
        dependencies: true,
        restoreDevelopmentDb: this.restore(projectId),
      });
      await this.ready(sandbox);
      const response = await this.call(sandbox, `/${kind}`, {
        path,
        line,
        character,
        source_generation: sourceGeneration,
      });
      if (response.status === 400)
        throw new VibeEasyError("request.validation_failed");
      if (!response.ok) throw await semanticQueryFailure(response);
      const parsed = CodeLocationsResultSchema.safeParse(
        await boundedJson(response),
      );
      if (
        !parsed.success ||
        parsed.data.locations.some((location) => {
          try {
            return (
              location.path.startsWith("/") ||
              location.path.split("/").includes("node_modules") ||
              resolveWorkspacePath(location.path) !==
                `${PROJECT_DIR}/${location.path}`
            );
          } catch {
            return true;
          }
        })
      )
        throw new Error("semantic_result_invalid");
      return parsed.data;
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw new VibeEasyError("workspace.unavailable", { cause: error });
    }
  }
}
