import type { McpServer } from "@modelcontextprotocol/server";
import type {
  ConsequenceClass,
  ToolAnnotations,
  ToolRetryGuidance,
} from "@vibeeasy/contracts";
import type { z } from "zod";
import type { McpToolRunner } from "./runner.js";

export type { ToolRetryGuidance };

export interface ToolDefinition<
  TInput extends z.ZodType = z.ZodType,
  TOutput extends z.ZodType = z.ZodType,
> {
  readonly name: string;
  readonly scope: string;
  readonly description: string;
  readonly inputSchema: TInput;
  readonly outputSchema: TOutput;
  readonly consequence: ConsequenceClass;
  readonly retry: ToolRetryGuidance;
  readonly bounded?: boolean;
  readonly annotations?: Partial<ToolAnnotations>;
}

export function deriveToolAnnotations(
  consequence: ConsequenceClass,
  retry: ToolRetryGuidance,
  overrides?: Partial<ToolAnnotations>,
): ToolAnnotations {
  const base: ToolAnnotations = (() => {
    switch (consequence) {
      case "READ":
        return {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        };
      case "DEVELOPMENT_WRITE":
        return {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: retry === "safe" || retry === "durable_intent",
          openWorldHint: true,
        };
      case "DURABLE_DEVELOPMENT_WRITE":
        return {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        };
      case "PRODUCTION_WRITE":
        return {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: retry === "durable_intent",
          openWorldHint: true,
        };
      case "LIFECYCLE_DESTRUCTIVE":
        return {
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: false,
        };
    }
  })();

  return {
    ...base,
    ...overrides,
  };
}

export function registerVibeEasyTool<
  TInput extends z.ZodType,
  TOutput extends z.ZodType,
>(
  server: McpServer,
  runner: McpToolRunner,
  definition: ToolDefinition<TInput, TOutput>,
  handler: (input: z.infer<TInput>) => Promise<z.infer<TOutput>>,
  options?: {
    summary?: (result: z.infer<TOutput>) => string;
    image?: (result: z.infer<TOutput>) => {
      bytes: Uint8Array;
      mimeType: string;
    };
    structured?: (result: z.infer<TOutput>) => Record<string, unknown>;
  },
): void {
  if (!definition.name || !definition.scope || !definition.description) {
    throw new Error(
      `Tool definition ${definition.name ?? "unnamed"} missing name, scope, or description`,
    );
  }
  if (!definition.consequence) {
    throw new Error(
      `Tool definition ${definition.name} missing consequence metadata`,
    );
  }
  if (!definition.retry) {
    throw new Error(
      `Tool definition ${definition.name} missing retry guidance metadata`,
    );
  }
  if (!definition.inputSchema || !definition.outputSchema) {
    throw new Error(
      `Tool definition ${definition.name} missing inputSchema or outputSchema`,
    );
  }

  const annotations = deriveToolAnnotations(
    definition.consequence,
    definition.retry,
    definition.annotations,
  );

  (
    server.registerTool as unknown as (
      name: string,
      config: unknown,
      cb: (input: unknown) => unknown,
    ) => void
  )(
    definition.name,
    {
      description: definition.description,
      inputSchema: definition.inputSchema,
      outputSchema: definition.outputSchema,
      annotations,
    },
    (input) =>
      runner(
        definition.scope,
        () => handler(input as z.infer<TInput>),
        options,
      ),
  );
}
