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
import {
  decodeSemanticFailure,
  SAFE_SEMANTIC_FAILURES,
} from "../../semantic/failure.mjs";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { CodeIntelligenceRuntime } from "../ide/code-intelligence.js";
import type { DevelopmentDbRecovery, WorkspaceSource } from "../ide/runtime.js";
import { resolveWorkspacePath } from "./files.js";
import { executionEnvironment, SEMANTIC_PORT } from "./native-io.js";
import { MAX_OUTPUT_BYTES, PROJECT_DIR, waitForRolePort } from "./processes.js";
import { getProjectSandbox } from "./runtime.js";
import { WorkspaceManager } from "./workspace.js";

const SEMANTIC_SCRIPT = "/opt/vibeeasy-code-intelligence/outline-server.mjs";

const MAX_SEMANTIC_RESPONSE_BYTES =
  Math.max(
    MAX_OUTLINE_SYMBOLS * (MAX_OUTLINE_NAME_LENGTH * 8 + 256),
    MAX_CODE_LOCATIONS * 2048,
    MAX_CODE_DIAGNOSTICS * (MAX_CODE_DIAGNOSTIC_MESSAGE * 4 + 512),
  ) + 4096;

async function boundedJson(
  response: Response,
  timeoutMs: number,
): Promise<unknown> {
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_SEMANTIC_RESPONSE_BYTES) {
    throw new Error("semantic_response_too_large");
  }
  if (!response.body) throw new Error("semantic_response_missing");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error("semantic_response_timeout")),
      timeoutMs,
    );
  });
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), expired]);
      if (done) break;
      total += value.byteLength;
      if (total > MAX_SEMANTIC_RESPONSE_BYTES) {
        throw new Error("semantic_response_too_large");
      }
      chunks.push(value);
    }
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
    // JSON decoder messages may quote customer source. Keep type and native frames.
    const error = new SyntaxError("Semantic response is invalid JSON");
    const prefix = `${cause.name}: ${cause.message}`;
    if (cause.stack?.startsWith(prefix))
      error.stack = `${error.name}: ${error.message}${cause.stack.slice(prefix.length)}`;
    throw Object.assign(error, { phase: "semantic.response.decode" });
  }
}

async function semanticQueryFailure(
  response: Response,
  timeoutMs: number,
): Promise<Error> {
  let category = "unknown";
  let cause: unknown;
  try {
    const payload = await boundedJson(response, timeoutMs);
    if (payload && typeof payload === "object") {
      if (
        "category" in payload &&
        typeof payload.category === "string" &&
        SAFE_SEMANTIC_FAILURES.has(payload.category)
      )
        category = payload.category;
      if ("failure" in payload)
        cause =
          decodeSemanticFailure(payload.failure) ??
          new Error("semantic_failure_protocol_invalid");
    }
  } catch (error) {
    cause = error;
  }
  return Object.assign(new Error(`semantic_query_${category}`, { cause }), {
    phase: "semantic.response.failure",
    status: response.status,
  });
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
    ) => ReturnType<typeof getProjectSandbox> = getProjectSandbox,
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
    sandbox: ReturnType<typeof getProjectSandbox>,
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
    return sandbox.fetchSemantic(
      new Request(`http://localhost:${SEMANTIC_PORT}${pathname}`, {
        method: input === undefined ? "GET" : "POST",
        headers: {
          "content-type": "application/json",
        },
        body: input === undefined ? undefined : JSON.stringify(input),
      }),
    );
  }

  private async existing(sandbox: ReturnType<typeof getProjectSandbox>) {
    const role = await sandbox.inspectRole("semantic");
    return role?.state === "running" ? role : null;
  }

  private async healthy(
    sandbox: ReturnType<typeof getProjectSandbox>,
    generation: string,
  ): Promise<Error | undefined> {
    try {
      const response = await this.call(sandbox, "/health");
      if (!response.ok)
        return await semanticQueryFailure(
          response,
          this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        );
      const payload = await boundedJson(
        response,
        this.runtimeConfig.workspace.semanticReadyTimeoutMs,
      );
      const ready =
        typeof payload === "object" &&
        payload !== null &&
        (payload as Record<string, unknown>).generation === generation &&
        (payload as Record<string, unknown>).ready === true &&
        (payload as Record<string, unknown>).source === "workspace";
      if (ready) return undefined;
      const detail =
        payload && typeof payload === "object" && "failure" in payload
          ? (decodeSemanticFailure(payload.failure) ??
            new Error("semantic_failure_protocol_invalid"))
          : undefined;
      return Object.assign(
        new Error("semantic_health_unready", { cause: detail }),
        { phase: "semantic.health.readiness" },
      );
    } catch (cause) {
      return Object.assign(
        new Error("semantic_health_observation_failed", { cause }),
        { phase: "semantic.health.observe" },
      );
    }
  }

  private async ready(
    sandbox: ReturnType<typeof getProjectSandbox>,
  ): Promise<void> {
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
    let observation: Error | undefined;
    if (
      process &&
      process.command.slice(3).join("\0") === settings.join("\0")
    ) {
      observation = await this.healthy(sandbox, process.command[2] as string);
      if (!observation) return;
    }
    const deadlineMs =
      Date.now() + this.runtimeConfig.workspace.semanticReadyTimeoutMs;
    if (process) {
      try {
        await sandbox.stopRole("semantic", deadlineMs, process.id);
      } catch (error) {
        if (!observation) throw error;
        const cause = new AggregateError(
          [error, observation],
          "semantic_recovery_stop_failed",
          { cause: error },
        );
        if (error instanceof VibeEasyError)
          throw new VibeEasyError(error.code, { cause });
        throw cause;
      }
    }
    const generation = crypto.randomUUID();
    let launchedId: string | undefined;
    let launched = false;
    try {
      const started = await sandbox.startRole("semantic", {
        argv: ["node", SEMANTIC_SCRIPT, generation, ...settings],
        cwd: PROJECT_DIR,
        env: executionEnvironment(),
        deadlineMs,
        maxOutputBytes: MAX_OUTPUT_BYTES,
      });
      launchedId = started.id;
      launched = true;
      await waitForRolePort(sandbox, "semantic", SEMANTIC_PORT, deadlineMs);
      const healthFailure = await this.healthy(sandbox, generation);
      if (healthFailure)
        throw new Error("semantic_sidecar_unready", { cause: healthFailure });
    } catch (error) {
      const cause = observation
        ? new AggregateError([error, observation], "semantic_recovery_failed", {
            cause: error,
          })
        : error;
      // Expired/unknown startup retains ownership for later inspection, never
      // blindly clears a role that may still be alive.
      if (launched && Date.now() < deadlineMs) {
        try {
          await sandbox.stopRole("semantic", deadlineMs, launchedId);
        } catch (cleanupError) {
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new AggregateError(
              [cause, cleanupError],
              "semantic_startup_cleanup_failed",
            ),
          });
        }
      }
      throw new VibeEasyError("workspace.outcome_unknown", { cause });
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
      if (!response.ok)
        throw await semanticQueryFailure(
          response,
          this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        );
      const payload = await boundedJson(
        response,
        this.runtimeConfig.workspace.semanticReadyTimeoutMs,
      );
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
      if (!response.ok)
        throw await semanticQueryFailure(
          response,
          this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        );
      const parsed = CodeDiagnosticsResultSchema.safeParse(
        await boundedJson(
          response,
          this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        ),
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
      if (!response.ok)
        throw await semanticQueryFailure(
          response,
          this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        );
      const parsed = CodeLocationsResultSchema.safeParse(
        await boundedJson(
          response,
          this.runtimeConfig.workspace.semanticReadyTimeoutMs,
        ),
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
