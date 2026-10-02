import { isDeepStrictEqual } from "node:util";
import {
  InspectProjectInputSchema,
  ListProjectsInputSchema,
  RenameProjectInputSchema,
  SearchProjectsInputSchema,
} from "@vibeeasy/contracts";
import { z } from "zod";
import { MAX_TOOL_CALLS } from "./config.js";
import type { ObservedCall } from "./fixture.js";

const FunctionCall = z.object({
  id: z.string().min(1),
  type: z.literal("function"),
  function: z.object({ name: z.string().min(1), arguments: z.string() }),
});
const Completion = z.object({
  choices: z
    .array(
      z.object({
        message: z
          .object({
            role: z.literal("assistant"),
            content: z.string().nullable().optional(),
            tool_calls: z.array(FunctionCall).optional(),
          })
          .passthrough(),
        finish_reason: z.enum(["stop", "tool_calls", "length"]),
      }),
    )
    .length(1),
  usage: z
    .object({ prompt_tokens: z.number(), completion_tokens: z.number() })
    .optional(),
});
const schemas = {
  "projects.list": ListProjectsInputSchema,
  "projects.search": SearchProjectsInputSchema,
  "projects.inspect": InspectProjectInputSchema,
  "projects.rename": RenameProjectInputSchema,
};
export function parseChat(value: unknown) {
  const parsed = Completion.safeParse(value);
  if (!parsed.success)
    throw new Error(
      "Malformed local inference completion field/type (values suppressed)",
    );
  const choice = parsed.data.choices[0];
  if (!choice) throw new Error("Missing local inference choice");
  const calls = choice.message.tool_calls ?? [];
  if (choice.finish_reason === "length")
    throw new Error("Model output token budget exhausted");
  if ((choice.finish_reason === "tool_calls") !== calls.length > 0)
    throw new Error(
      "local inference finish_reason disagrees with structured tool_calls",
    );
  return { message: choice.message, calls, usage: parsed.data.usage };
}
export function validateArguments(name: string, args: Record<string, unknown>) {
  const schema = schemas[name as keyof typeof schemas];
  if (!schema)
    throw new Error(
      "Model selected a tool outside this provider-free acceptance boundary",
    );
  const validated = schema.safeParse(args);
  if (
    !validated.success ||
    !Object.keys(args).every((key) => Object.hasOwn(validated.data, key))
  )
    throw new Error(
      `Model arguments failed canonical ${name} schema or contained invented fields`,
    );
}
export interface ModelCall {
  tool: string;
  arguments: Record<string, unknown>;
  output: string;
  turn: number;
}
export function verifyCalls(
  calls: ModelCall[],
  allowed: string[],
  observed: ObservedCall[],
) {
  if (
    !calls.length ||
    calls.length > MAX_TOOL_CALLS ||
    calls.length !== observed.length
  )
    throw new Error(
      "Model call count disagrees with bounded real MCP observation",
    );
  for (const [index, call] of calls.entries()) {
    if (!allowed.includes(call.tool))
      throw new Error("Model called a disallowed tool");
    validateArguments(call.tool, call.arguments);
    const actual = observed[index];
    if (
      actual?.name !== call.tool ||
      !isDeepStrictEqual(actual.arguments, call.arguments)
    )
      throw new Error(
        "Model tool arguments/order disagree with actual MCP request",
      );
  }
  return calls;
}
