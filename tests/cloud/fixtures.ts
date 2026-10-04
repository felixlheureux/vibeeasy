import { randomUUID } from "node:crypto";
import { encodeId } from "../../packages/contracts/src/index.js";
import { PreviewBrowser } from "./browser.js";
import type { CloudTestConfig } from "./config.js";
import type { CloudMcpClient } from "./mcp.js";
import { CloudflareFixture } from "./providers/cloudflare.js";
import type { GitHubRepositoryFixture } from "./providers/github.js";
import { PostgresFixture } from "./providers/postgres.js";

export function createRunId(): string {
  return `cloud-${randomUUID().slice(0, 8)}`;
}

export interface CleanupOptions {
  logger?: ((message: string) => void) | undefined;
  customSecrets?: string[] | undefined;
}

export interface FailureDiagnostics {
  capturedAt: string;
  runId?: string | undefined;
  environment?: string | undefined;
  release?: string | undefined;
  contractVersion?: number | undefined;
  error: {
    name: string;
    message: string;
    stack?: string | undefined;
    status?: number | undefined;
    requestId?: string | undefined;
    operationId?: string | undefined;
    errorId?: string | undefined;
  };
  resources: {
    projectId?: string | undefined;
    workspaceId?: string | undefined;
    userEmail?: string | undefined;
    githubRepository?: string | undefined;
    placementObservation?: string | null | undefined;
  };
  workspace?:
    | {
        status?: string | undefined;
        logsTail?: string | undefined;
        error?: string | undefined;
      }
    | undefined;
  git?:
    | {
        remoteDevBranchSha?: string | undefined;
        error?: string | undefined;
      }
    | undefined;
  cleanup?: Record<string, "succeeded" | "failed" | "skipped"> | undefined;
}

export interface CloudResourceOwnership {
  browser: { close(): Promise<void> };
  client?: { close(): Promise<void> } | undefined;
  cloudflare: {
    cleanup(projectId?: string): Promise<void>;
    inspectDiagnostics?(sandboxName?: string): Promise<{
      matchedInstance?:
        | {
            durableObjectId: string | null;
            name: string | null;
            state: string;
          }
        | undefined;
      error?: string | undefined;
    }>;
  };
  github?:
    | {
        delete(): Promise<void>;
        branchSha?(): Promise<string>;
        fullName?: string | undefined;
      }
    | undefined;
  postgres: {
    cleanup(input: {
      projectId?: string | undefined;
      workspaceId?: string | undefined;
      userEmail?: string | undefined;
    }): Promise<void>;
    close(): Promise<void>;
  };
  projectId?: string | undefined;
  workspaceId?: string | undefined;
  userEmail?: string | undefined;
  runId?: string | undefined;
  config?: CloudTestConfig | undefined;
  captureDiagnostics?(
    primary: unknown,
  ): Promise<Partial<FailureDiagnostics> | undefined>;
}

/**
 * Redacts tokens, private keys, passwords, cookies, and secret values
 * from diagnostic text before emission.
 */
export function redactSecrets(input: string, customSecrets?: string[]): string {
  if (!input) return "";

  let result = input;

  // 1. Custom literal secrets if provided
  if (customSecrets && customSecrets.length > 0) {
    for (const secret of customSecrets) {
      if (secret && typeof secret === "string" && secret.trim().length >= 4) {
        const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        result = result.replace(new RegExp(escaped, "g"), "[REDACTED]");
      }
    }
  }

  // 2. PEM Private Keys
  result = result.replace(
    /-----BEGIN [A-Z0-9_\s-]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9_\s-]*PRIVATE KEY-----/g,
    "[REDACTED_PRIVATE_KEY]",
  );

  // 3. Database URLs with passwords (postgres, postgresql, mysql, etc.)
  result = result.replace(
    /([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)([^@\s/]+)(@)/gi,
    "$1[REDACTED]$3",
  );

  // 4. GitHub tokens: ghp_, gho_, ghu_, ghs_, ghr_, github_pat_
  result = result.replace(
    /\b(gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{22,})\b/g,
    "[REDACTED]",
  );

  // 5. Cloudflare prefixed tokens: cf_...
  result = result.replace(/\bcf_[A-Za-z0-9_]{16,}\b/gi, "[REDACTED]");

  // 6. Bearer tokens in headers or plain text
  result = result.replace(
    /\bBearer\s+[A-Za-z0-9._\-~+/]{10,}=*/g,
    "Bearer [REDACTED]",
  );

  // 7. Authorization headers
  result = result.replace(
    /(authorization\s*:\s*(?:Bearer\s+)?)[^\r\n,;]+/gi,
    "$1[REDACTED]",
  );

  // 8. Session cookies and sensitive cookie key-values
  result = result.replace(
    /\b(better-auth\.session_token|session_token|session|auth_token|refresh_token)=([^;\s,]+)/gi,
    "$1=[REDACTED]",
  );

  // 9. Sensitive JSON fields
  result = result.replace(
    /"(password|secret|api[_-]?token|api[_-]?key|private[_-]?key|access[_-]?token|client[_-]?secret|session[_-]?token|code[_-]?verifier|refresh[_-]?token)"\s*:\s*"[^"]*"/gi,
    '"$1": "[REDACTED]"',
  );

  // 10. Sensitive query parameters
  result = result.replace(
    /([?&](?:token|secret|password|api[_-]?key|access[_-]?token|code[_-]?verifier|code)=)([^&]+)/gi,
    "$1[REDACTED]",
  );

  return result;
}

/**
 * Bounds log tails to a maximum line and byte count.
 */
export function boundLogTail(
  text: string,
  maxLines = 50,
  maxBytes = 10_240,
): string {
  if (!text) return "";
  const lines = text.split("\n");
  const tailLines = lines.length > maxLines ? lines.slice(-maxLines) : lines;
  let joined = tailLines.join("\n");
  if (joined.length > maxBytes) {
    joined = `[... truncated ...]\n${joined.slice(-maxBytes)}`;
  } else if (lines.length > maxLines) {
    joined = `[... truncated (${lines.length - maxLines} earlier lines omitted) ...]\n${joined}`;
  }
  return joined;
}

function extractRegex(text: string, regex: RegExp): string | undefined {
  const match = text.match(regex);
  return match?.[1] ? match[1] : undefined;
}

function extractCustomSecrets(resources: CloudResourceOwnership): string[] {
  const secrets: string[] = [];
  const add = (val?: string) => {
    if (val && typeof val === "string" && val.trim().length >= 4) {
      secrets.push(val.trim());
    }
  };

  if (resources.config) {
    add(resources.config.databaseUrl);
    try {
      const parsed = new URL(resources.config.databaseUrl);
      if (parsed.password) add(parsed.password);
    } catch {}
    add(resources.config.cloudflare?.apiToken);
    add(resources.config.github?.privateKey);
  }

  add(process.env.BETTER_AUTH_SECRET);
  add(process.env.SANDBOX_ACCESS_SECRET);

  return secrets;
}

function extractErrorDetails(
  error: unknown,
  customSecrets?: string[],
): FailureDiagnostics["error"] {
  if (error instanceof Error) {
    const errObj = error as unknown as Record<string, unknown>;
    const status =
      typeof errObj.status === "number" ? errObj.status : undefined;
    const msg = error.message || "";
    const requestId =
      typeof errObj.requestId === "string"
        ? errObj.requestId
        : typeof errObj.request_id === "string"
          ? errObj.request_id
          : extractRegex(
              msg,
              /\b(?:request_id|requestId)["':\s=]+([a-zA-Z0-9_-]+)/,
            );
    const operationId =
      typeof errObj.operationId === "string"
        ? errObj.operationId
        : typeof errObj.operation_id === "string"
          ? errObj.operation_id
          : extractRegex(
              msg,
              /\b(?:operation_id|operationId)["':\s=]+([a-zA-Z0-9_-]+)/,
            );
    const errorId =
      typeof errObj.errorId === "string"
        ? errObj.errorId
        : typeof errObj.error_id === "string"
          ? errObj.error_id
          : extractRegex(
              msg,
              /\b(?:error_id|errorId)["':\s=]+([a-zA-Z0-9_-]+)/,
            );

    return {
      name: error.name || "Error",
      message: redactSecrets(msg, customSecrets),
      stack: error.stack
        ? redactSecrets(error.stack, customSecrets)
        : undefined,
      status,
      requestId,
      operationId,
      errorId,
    };
  }

  return {
    name: "UnknownError",
    message: redactSecrets(String(error), customSecrets),
  };
}

export function formatDiagnosticBlock(diagnostics: FailureDiagnostics): string {
  const lines: string[] = [
    "================================================================================",
    "                    VIBEEASY CLOUD FAILURE DIAGNOSTICS",
    "================================================================================",
    `Captured At:        ${diagnostics.capturedAt}`,
    `Run ID:             ${diagnostics.runId ?? "unknown"}`,
    `Environment:        ${diagnostics.environment ?? "unknown"}${
      diagnostics.contractVersion
        ? ` (Contract v${diagnostics.contractVersion})`
        : ""
    }`,
    `Release:            ${diagnostics.release ?? "unknown"}`,
    `Project ID:         ${diagnostics.resources.projectId ?? "none"}`,
    `Workspace ID:       ${diagnostics.resources.workspaceId ?? "none"}`,
    `User Email:         ${diagnostics.resources.userEmail ?? "none"}`,
    "",
    "--- PRIMARY ERROR ---",
    `Name:               ${diagnostics.error.name}`,
    `Message:            ${diagnostics.error.message}`,
  ];

  if (diagnostics.error.status !== undefined) {
    lines.push(`Status:             ${diagnostics.error.status}`);
  }
  if (diagnostics.error.requestId) {
    lines.push(`Request ID:         ${diagnostics.error.requestId}`);
  }
  if (diagnostics.error.operationId) {
    lines.push(`Operation ID:       ${diagnostics.error.operationId}`);
  }
  if (diagnostics.error.errorId) {
    lines.push(`Error ID:           ${diagnostics.error.errorId}`);
  }
  if (diagnostics.error.stack) {
    lines.push("Stack Trace:");
    lines.push(diagnostics.error.stack);
  }

  lines.push("", "--- PROVIDER RESOURCES ---");
  lines.push(
    `GitHub Repository:  ${diagnostics.resources.githubRepository ?? "none"}`,
  );
  if (diagnostics.git?.remoteDevBranchSha) {
    lines.push(`Remote Dev SHA:     ${diagnostics.git.remoteDevBranchSha}`);
  } else if (diagnostics.git?.error) {
    lines.push(`Git Status Error:   ${diagnostics.git.error}`);
  }
  lines.push(
    `Cloudflare Instance:${diagnostics.resources.placementObservation ?? "none"}`,
  );

  if (diagnostics.workspace) {
    lines.push("", "--- WORKSPACE STATE ---");
    if (diagnostics.workspace.status) {
      lines.push(`Workspace Status:   ${diagnostics.workspace.status}`);
    }
    if (diagnostics.workspace.logsTail) {
      lines.push("Dev-Server Logs (Tail):");
      lines.push(diagnostics.workspace.logsTail);
    }
    if (diagnostics.workspace.error) {
      lines.push(`Inspection Error:   ${diagnostics.workspace.error}`);
    }
  }

  if (diagnostics.cleanup && Object.keys(diagnostics.cleanup).length > 0) {
    lines.push("", "--- CLEANUP STAGES ---");
    for (const [stage, outcome] of Object.entries(diagnostics.cleanup)) {
      lines.push(`${stage.padEnd(20)}: ${outcome}`);
    }
  }

  lines.push(
    "================================================================================",
  );
  return redactSecrets(lines.join("\n"));
}

export async function captureFailureDiagnostics(
  resources: CloudResourceOwnership,
  primary: unknown,
  options?: CleanupOptions,
): Promise<FailureDiagnostics> {
  const customSecrets = [
    ...(options?.customSecrets ?? []),
    ...extractCustomSecrets(resources),
  ];

  const errorDetails = extractErrorDetails(primary, customSecrets);

  const diagnostics: FailureDiagnostics = {
    capturedAt: new Date().toISOString(),
    runId: resources.runId,
    environment: resources.config?.environment,
    release: process.env.VIBEEASY_RELEASE || "local",
    contractVersion: resources.config?.contractVersion,
    error: errorDetails,
    resources: {
      projectId: resources.projectId,
      workspaceId: resources.workspaceId,
      userEmail: resources.userEmail,
      githubRepository: resources.github?.fullName,
    },
  };

  if (typeof resources.captureDiagnostics === "function") {
    try {
      const extra = await Promise.race([
        resources.captureDiagnostics(primary),
        new Promise<undefined>((_, reject) =>
          setTimeout(
            () => reject(new Error("captureDiagnostics timed out")),
            4000,
          ),
        ),
      ]);
      if (extra) {
        if (extra.workspace) {
          diagnostics.workspace = {
            ...extra.workspace,
            logsTail: extra.workspace.logsTail
              ? boundLogTail(
                  redactSecrets(extra.workspace.logsTail, customSecrets),
                )
              : undefined,
          };
        }
        if (extra.git) diagnostics.git = extra.git;
        if (extra.resources) {
          diagnostics.resources = {
            ...diagnostics.resources,
            ...extra.resources,
          };
        }
      }
    } catch (hookError) {
      diagnostics.workspace = {
        error: `Diagnostic capture hook failed: ${
          hookError instanceof Error ? hookError.message : String(hookError)
        }`,
      };
    }
  }

  return diagnostics;
}

export async function cleanupCloudResources(
  resources: CloudResourceOwnership,
  primary?: unknown,
  options?: CleanupOptions,
): Promise<void> {
  let diagnostics: FailureDiagnostics | undefined;

  // If the test failed, capture and log actionable diagnostics BEFORE teardown
  if (primary !== undefined) {
    const customSecrets = [
      ...(options?.customSecrets ?? []),
      ...extractCustomSecrets(resources),
    ];
    try {
      diagnostics = await captureFailureDiagnostics(
        resources,
        primary,
        options,
      );
      const formatted = formatDiagnosticBlock(diagnostics);
      const logger = options?.logger ?? console.error;
      logger(formatted);
    } catch (diagnosticError) {
      const logger = options?.logger ?? console.error;
      logger(
        `[DIAGNOSTICS_FAILURE] Failed to capture diagnostics: ${
          diagnosticError instanceof Error
            ? redactSecrets(diagnosticError.message, customSecrets)
            : redactSecrets(String(diagnosticError), customSecrets)
        }`,
      );
    }
  }

  const stageOutcomes: Record<string, "succeeded" | "failed" | "skipped"> = {};
  const errors: unknown[] = [];
  const attempt = async (name: string, action: () => Promise<void>) => {
    try {
      await action();
      stageOutcomes[name] = "succeeded";
    } catch (error) {
      stageOutcomes[name] = "failed";
      errors.push(error);
    }
  };

  await attempt("browser", () => resources.browser.close());
  await attempt("client", () => resources.client?.close() ?? Promise.resolve());
  await attempt("cloudflare", () =>
    resources.cloudflare.cleanup(resources.projectId),
  );
  await attempt(
    "github",
    () => resources.github?.delete() ?? Promise.resolve(),
  );
  await attempt("postgres", () =>
    resources.postgres.cleanup({
      projectId: resources.projectId,
      workspaceId: resources.workspaceId,
      userEmail: resources.userEmail,
    }),
  );
  await attempt("postgres_close", () => resources.postgres.close());

  if (diagnostics) {
    diagnostics.cleanup = stageOutcomes;
  }

  if (errors.length > 0) {
    throw new AggregateError(
      primary === undefined ? errors : [primary, ...errors],
      `CLEANUP: ${errors.length} cleanup action(s) failed`,
    );
  }
}

/** Owns the concrete resources in dependency-safe cleanup order. */
export class CloudAcceptanceWorld implements CloudResourceOwnership {
  readonly runId: string;
  readonly browser = new PreviewBrowser();
  readonly postgres: PostgresFixture;
  readonly cloudflare: CloudflareFixture;
  client: CloudMcpClient | undefined;
  github: GitHubRepositoryFixture | undefined;
  userEmail: string | undefined;
  workspaceId: string | undefined;
  projectId: string | undefined;
  private disposed = false;
  readonly config: CloudTestConfig;

  constructor(config: CloudTestConfig, runId?: string) {
    this.config = config;
    this.runId = runId ?? createRunId();
    this.cloudflare = new CloudflareFixture(config.cloudflare);
    this.postgres = new PostgresFixture(config, (projectId, keys) =>
      this.cloudflare.deleteSnapshotObjects(projectId, keys),
    );
  }

  static async run<T>(
    config: CloudTestConfig,
    action: (world: CloudAcceptanceWorld) => Promise<T>,
    runId?: string,
    options?: CleanupOptions,
  ): Promise<T> {
    const world = new CloudAcceptanceWorld(config, runId);
    let primary: unknown;
    try {
      return await action(world);
    } catch (error) {
      primary = error;
      throw error;
    } finally {
      await world.dispose(primary, options);
    }
  }

  async captureDiagnostics(
    _primary: unknown,
  ): Promise<Partial<FailureDiagnostics>> {
    const extra: Partial<FailureDiagnostics> = {
      resources: {
        projectId: this.projectId,
        workspaceId: this.workspaceId,
        userEmail: this.userEmail,
        githubRepository: this.github?.fullName,
      },
    };

    if (
      this.projectId &&
      typeof this.cloudflare.inspectDiagnostics === "function"
    ) {
      try {
        const diag = await Promise.race([
          this.cloudflare.inspectDiagnostics(this.projectId),
          new Promise<undefined>((_, reject) =>
            setTimeout(
              () => reject(new Error("Cloudflare query timed out")),
              3000,
            ),
          ),
        ]);
        if (diag?.matchedInstance && extra.resources) {
          extra.resources.placementObservation = JSON.stringify(
            diag.matchedInstance,
          );
        }
      } catch {}
    }

    if (this.github && typeof this.github.branchSha === "function") {
      try {
        const sha = await Promise.race([
          this.github.branchSha(),
          new Promise<string>((_, reject) =>
            setTimeout(() => reject(new Error("GitHub query timed out")), 3000),
          ),
        ]);
        extra.git = { remoteDevBranchSha: sha };
      } catch (gitErr) {
        extra.git = {
          error: gitErr instanceof Error ? gitErr.message : String(gitErr),
        };
      }
    }

    if (this.client && this.projectId) {
      try {
        const publicProjectId = this.projectId.startsWith("prj_")
          ? this.projectId
          : `prj_${encodeId(this.projectId)}`;
        const status = await Promise.race([
          this.client.callTool("workspace.status", {
            project_id: publicProjectId,
          }),
          new Promise<Record<string, unknown>>((_, reject) =>
            setTimeout(
              () => reject(new Error("workspace.status timed out")),
              3000,
            ),
          ),
        ]);
        let logsTail: string | undefined;
        try {
          const logs = await Promise.race([
            this.client.callTool("workspace.logs", {
              project_id: publicProjectId,
              limit: 50,
            }),
            new Promise<Record<string, unknown>>((_, reject) =>
              setTimeout(
                () => reject(new Error("workspace.logs timed out")),
                3000,
              ),
            ),
          ]);
          if (logs && typeof logs.logs === "string") {
            logsTail = logs.logs;
          }
        } catch {}

        extra.workspace = {
          status: status?.status ? String(status.status) : undefined,
          logsTail,
        };
      } catch (wsErr) {
        extra.workspace = {
          error: wsErr instanceof Error ? wsErr.message : String(wsErr),
        };
      }
    }

    return extra;
  }

  async dispose(primary?: unknown, options?: CleanupOptions): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    await cleanupCloudResources(this, primary, options);
  }
}
