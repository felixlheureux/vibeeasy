import { createInsufficientScopeError } from "better-auth/oauth2";
import { mcpToolError, normalizeError } from "../errors.js";
import type { Telemetry } from "../observability.js";

type ToolSuccess<T> = {
  content: [{ type: "text"; text: string }];
  structuredContent: T;
};

type ToolFailure = {
  content: [{ type: "text"; text: string }];
  isError: true;
};

export type McpToolRunner = <T>(
  scope: string,
  action: () => Promise<T>,
) => Promise<ToolSuccess<T> | ToolFailure>;

function toolResult<T>(value: T): ToolSuccess<T> {
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value,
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
