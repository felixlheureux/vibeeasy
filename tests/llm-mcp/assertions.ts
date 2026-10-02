import { isDeepStrictEqual } from "node:util";
import {
  InspectProjectInputSchema,
  ListProjectsInputSchema,
  RenameProjectInputSchema,
  SearchProjectsInputSchema,
} from "@vibeeasy/contracts";
import { z } from "zod";
import { MAX_TOOL_CALLS, SERVER_LABEL } from "./config.js";
import type { ObservedCall } from "./fixture.js";

const ToolCall = z.object({
  type: z.literal("tool_call"),
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  output: z.string(),
  provider_info: z.object({
    type: z.literal("ephemeral_mcp"),
    server_label: z.literal(SERVER_LABEL),
  }),
});
const Chat = z.object({
  model_instance_id: z.string(),
  output: z.array(
    z.discriminatedUnion("type", [
      ToolCall,
      z.object({ type: z.literal("message"), content: z.string() }),
      z.object({ type: z.literal("reasoning"), content: z.string() }),
      z.object({
        type: z.literal("invalid_tool_call"),
        metadata: z.object({
          type: z.enum(["invalid_name", "invalid_arguments"]),
          tool_name: z.string(),
        }),
      }),
    ]),
  ),
  stats: z.record(z.string(), z.number()).optional(),
});

const schemas = {
  "projects.list": ListProjectsInputSchema,
  "projects.search": SearchProjectsInputSchema,
  "projects.inspect": InspectProjectInputSchema,
  "projects.rename": RenameProjectInputSchema,
};

export function parseChat(value: unknown) {
  const parsed = Chat.safeParse(value);
  if (!parsed.success)
    throw new Error(
      `Malformed LM Studio response: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}:${issue.code}`).join(", ")} (values suppressed)`,
    );
  if (parsed.data.output.some((item) => item.type === "invalid_tool_call"))
    throw new Error(
      "LM Studio reported invalid_tool_call; model name/arguments were rejected",
    );
  return {
    calls: parsed.data.output.filter((item) => item.type === "tool_call"),
    stats: parsed.data.stats,
  };
}

export function verifyCalls(
  value: unknown,
  allowed: string[],
  observed: ObservedCall[],
) {
  const { calls, stats } = parseChat(value);
  if (
    !calls.length ||
    calls.length > MAX_TOOL_CALLS ||
    calls.length !== observed.length
  )
    throw new Error(
      "Model call count disagrees with bounded real MCP observation",
    );
  const remaining = [...observed];
  for (const call of calls) {
    if (!allowed.includes(call.tool) || !(call.tool in schemas))
      throw new Error("Model called a disallowed or unsupported tool");
    const schema = schemas[call.tool as keyof typeof schemas];
    const validated = schema.safeParse(call.arguments);
    if (
      !validated.success ||
      !Object.keys(call.arguments).every((key) => key in validated.data)
    )
      throw new Error(
        `Model arguments failed canonical ${call.tool} schema or contained invented fields`,
      );
    const index = remaining.findIndex(
      (actual) =>
        actual.name === call.tool &&
        isDeepStrictEqual(actual.arguments, call.arguments),
    );
    if (index < 0)
      throw new Error("Model tool arguments disagree with actual MCP request");
    remaining.splice(index, 1);
  }
  // Print only selected safe metrics and known tool names. No output/arguments/hidden reasoning.
  console.log(
    JSON.stringify({
      tools: calls.map((call) => call.tool),
      input_tokens: stats?.input_tokens,
      output_tokens: stats?.total_output_tokens,
      tokens_per_second: stats?.tokens_per_second,
    }),
  );
  return calls;
}
