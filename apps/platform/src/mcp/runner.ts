import { mcpToolError, VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";

type ToolSuccess = {
  content: Array<
    | { type: "text"; text: string }
    | { type: "image"; data: string; mimeType: string }
  >;
  structuredContent: Record<string, unknown>;
};

type ToolFailure = {
  content: { type: "text"; text: string }[];
  isError: true;
};

export interface McpToolRunOptions<T> {
  summary?: (value: T) => string;
  image?: (value: T) => { bytes: Uint8Array; mimeType: string };
  structured?: (value: T) => Record<string, unknown>;
}

export type McpToolRunner = <T>(
  scope: string,
  action: () => Promise<T>,
  options?: McpToolRunOptions<T>,
) => Promise<ToolSuccess | ToolFailure>;

function toStructuredContent(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { value };
}

function defaultSummary(value: unknown): string {
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (typeof record.summary === "string") return record.summary;
    if (typeof record.message === "string") return record.message;
    if (typeof record.name === "string" && typeof record.id === "string") {
      return `${record.name} (${record.id})`;
    }
    if (typeof record.status === "string") {
      return `Status: ${record.status}`;
    }
    if (record.workspace && typeof record.workspace === "object") {
      const wsp = record.workspace as Record<string, unknown>;
      if (typeof wsp.status === "string") {
        return `Workspace status: ${wsp.status}`;
      }
    }
    if (Array.isArray(record.apps)) {
      return `Found ${record.apps.length} app(s).`;
    }
    if (Array.isArray(record.files)) {
      return `Listed ${record.files.length} file(s).`;
    }
    if (Array.isArray(record.processes)) {
      return `${record.processes.length} process(es) running.`;
    }
    if (record.checkpointed === true) {
      return "Checkpointed workspace to development branch.";
    }
    if (record.written === true && typeof record.path === "string") {
      return `Wrote ${record.path}`;
    }
  }
  return "Success";
}

function toolResult<T>(value: T, options?: McpToolRunOptions<T>): ToolSuccess {
  const structured = options?.structured
    ? options.structured(value)
    : toStructuredContent(value);
  const text = options?.summary
    ? options.summary(value)
    : defaultSummary(value);
  const image = options?.image?.(value);
  return {
    content: [
      { type: "text", text },
      ...(image
        ? [
            {
              type: "image" as const,
              data: Buffer.from(image.bytes).toString("base64"),
              mimeType: image.mimeType,
            },
          ]
        : []),
    ],
    structuredContent: structured,
  };
}

export function createMcpToolRunner(
  scopes: ReadonlySet<string>,
  telemetry: Telemetry,
): McpToolRunner {
  return async <T>(
    scope: string,
    action: () => Promise<T>,
    options?: McpToolRunOptions<T>,
  ) => {
    if (!scopes.has(scope)) {
      const error = new VibeEasyError("auth.insufficient_scope");
      // Preserve the existing SDK tool-error presentation and required-scope guidance.
      error.message = `access token is missing required scope: ${scope}`;
      throw error;
    }

    try {
      return toolResult(await action(), options);
    } catch (error) {
      const errorId = telemetry.capture(error);
      return mcpToolError(
        error,
        errorId,
        telemetry.correlation?.operation_id,
        telemetry.correlation?.request_id,
      );
    }
  };
}
