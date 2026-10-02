import { parseArgs } from "node:util";
import { z } from "zod";

// Test tooling policy, never product RuntimeConfig.
export const MODEL_ALIAS = "vibeeasy-local-qwen";
export const CONTEXT_LENGTH = 8192;
export const REQUEST_TIMEOUT_MS = 180_000;
export const CLI_TIMEOUT_MS = 120_000;
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const MAX_TOOL_CALLS = 8;
export const MAX_TURNS = MAX_TOOL_CALLS + 1;
export const MAX_CHAT_BYTES = 128 * 1024;
export const STARTUP_TIMEOUT_MS = 120_000;
export const HEALTH_POLL_MS = 100;
export const HEALTH_TIMEOUT_MS = 2_000;
export const SHUTDOWN_TIMEOUT_MS = 5_000;
export const MAX_SERVER_LOG_BYTES = 16 * 1024;
export const MAX_OUTPUT_TOKENS = 2048;

export function cliOptions(
  args: string[],
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  const { values } = parseArgs({
    args: args.filter((arg) => arg !== "--"),
    options: {
      "model-path": { type: "string" },
      profile: { type: "string", default: "focused" },
    },
  });
  const modelPath = values["model-path"] ?? env.VIBEEASY_LLM_MODEL_PATH;
  if (!modelPath?.trim())
    throw new Error(
      "Supply VIBEEASY_LLM_MODEL_PATH or --model-path pointing to an explicitly downloaded Qwen GGUF. No weights are downloaded.",
    );
  return {
    modelPath,
    profile: z
      .enum(["focused", "no-instructions", "discovery"])
      .parse(values.profile),
  };
}

export function inferenceConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  return z
    .object({
      port: z.coerce.number().int().min(1).max(65535),
      profile: z.enum(["focused", "no-instructions", "discovery"]),
    })
    .parse({
      port: env.VIBEEASY_LLM_PORT,
      profile: env.VIBEEASY_LLM_PROFILE ?? "focused",
    });
}
