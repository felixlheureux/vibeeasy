import { parseArgs } from "node:util";
import { z } from "zod";

// Test tooling policy, never product RuntimeConfig.
export const DEFAULT_MODEL = "qwen/qwen3-4b-2507";
export const CONTEXT_LENGTH = 8192;
export const REQUEST_TIMEOUT_MS = 180_000;
export const CLI_TIMEOUT_MS = 120_000;
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const MAX_TOOL_CALLS = 8;
export const SERVER_PORT = 1234;
export const SERVER_LABEL = "vibeeasy-test";

export function cliOptions(args: string[]) {
  const { values } = parseArgs({
    args: args.filter((arg) => arg !== "--"),
    options: { model: { type: "string", default: DEFAULT_MODEL } },
  });
  return {
    model: z
      .string()
      .regex(/^[a-zA-Z0-9][\w./@-]*$/)
      .parse(values.model),
  };
}

export function apiToken(env: NodeJS.ProcessEnv = process.env) {
  return env.LM_API_TOKEN;
}

export function inferenceConfig(env: NodeJS.ProcessEnv = process.env) {
  return z
    .object({
      model: z.string().min(1),
      port: z.coerce.number().int().min(1).max(65535),
    })
    .parse({
      model: env.VIBEEASY_LLM_MODEL_INSTANCE,
      port: env.VIBEEASY_LLM_PORT,
    });
}
