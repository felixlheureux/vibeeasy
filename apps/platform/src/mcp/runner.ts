import { createInsufficientScopeError } from "better-auth/oauth2";
import { mcpToolError, normalizeError } from "../errors.js";
import type { Telemetry } from "../observability.js";

type ToolSuccess = {
  content: [{ type: "text"; text: string }];
  structuredContent: Record<string, unknown>;
};

type ToolFailure = {
  content: { type: "text"; text: string }[];
  isError: true;
};

export type McpToolRunner = <T>(
  scope: string,
  action: () => Promise<T>,
) => Promise<ToolSuccess | ToolFailure>;

function structuredContent(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { value };
}

function toolResult(value: unknown): ToolSuccess {
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: structuredContent(value),
  };
}

export function createMcpToolRunner(
  scopes: ReadonlySet<string>,
  telemetry: Telemetry,
): McpToolRunner {
  return async <T>(scope: string, action: () => Promise<T>) => {
    if (!scopes.has(scope)) throw createInsufficientScopeError([scope]);

    try {
      return toolResult(await action());
    } catch (error) {
      return mcpToolError(normalizeError(error), telemetry.capture(error));
    }
  };
}
