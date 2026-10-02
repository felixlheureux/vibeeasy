import type { Client } from "@modelcontextprotocol/client";
import { z } from "zod";
import { type ModelCall, parseChat, validateArguments } from "./assertions.js";
import {
  MAX_CHAT_BYTES,
  MAX_TOOL_CALLS,
  MAX_TURNS,
  REQUEST_TIMEOUT_MS,
} from "./config.js";
import { lmRequest } from "./lm-studio.js";

type DiscoveredTool = Awaited<ReturnType<Client["listTools"]>>["tools"][number];
export function functionsFromDiscovery(tools: DiscoveredTool[]) {
  const aliases = new Map<string, string>();
  const functions = tools.map((tool) => {
    const alias = tool.name.replaceAll(".", "_");
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(alias) || aliases.has(alias))
      throw new Error("MCP transport alias is invalid or ambiguous");
    aliases.set(alias, tool.name);
    return {
      type: "function" as const,
      function: {
        name: alias,
        description: tool.description,
        parameters: tool.inputSchema,
      },
    };
  });
  return { aliases, functions };
}
export function toolResult(result: Awaited<ReturnType<Client["callTool"]>>) {
  const content =
    result.structuredContent ??
    result.content
      .filter((item) => item.type === "text")
      .map((item) => item.text);
  const text = JSON.stringify({
    ...(result.isError ? { isError: true } : {}),
    content,
  });
  if (Buffer.byteLength(text) > MAX_CHAT_BYTES)
    throw new Error("MCP tool result exceeded model chat byte budget");
  return text;
}

/** Specific local test loop; no provider inference SDK, retries, or prose repair. */
export async function runAgent(
  options: {
    model: string;
    port: number;
    token?: string;
    input: string;
    tools: DiscoveredTool[];
    client: Pick<Client, "callTool">;
    instructions?: string;
  },
  request = lmRequest,
) {
  const { aliases, functions } = functionsFromDiscovery(options.tools);
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const messages: Record<string, unknown>[] = [
    ...(options.instructions
      ? [{ role: "system", content: options.instructions }]
      : []),
    { role: "user", content: options.input },
  ];
  const calls: ModelCall[] = [];
  const seenIds = new Set<string>();
  let inputTokens = 0;
  let outputTokens = 0;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    signal.throwIfAborted();
    const body = {
      model: options.model,
      messages,
      tools: functions,
      temperature: 0,
      max_tokens: 2048,
      stream: false,
      store: false,
    };
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_CHAT_BYTES)
      throw new Error("Model chat/definitions exceeded byte budget");
    const response = parseChat(
      await request(
        options.port,
        options.token,
        "chat/completions",
        body,
        fetch,
        signal,
      ),
    );
    inputTokens += response.usage?.prompt_tokens ?? 0;
    outputTokens += response.usage?.completion_tokens ?? 0;
    if (!response.calls.length)
      return { calls, turns: turn + 1, inputTokens, outputTokens };
    if (calls.length + response.calls.length > MAX_TOOL_CALLS)
      throw new Error("Model exceeded bounded tool-call budget");
    // Validate the whole requested batch before executing any call in it.
    const selected = response.calls.map((call) => {
      const name = aliases.get(call.function.name);
      if (!name) {
        console.log(
          JSON.stringify({
            event: "model.invalid_call",
            reason: "unknown_alias",
            turn,
          }),
        );
        throw new Error("Model called an unknown or disallowed function alias");
      }
      console.log(
        JSON.stringify({ event: "model.requested_tool", tool: name, turn }),
      );
      if (seenIds.has(call.id))
        throw new Error("Model repeated a tool_call_id");
      seenIds.add(call.id);
      let args: unknown;
      try {
        args = JSON.parse(call.function.arguments);
      } catch {
        throw new Error(
          "Model function arguments are malformed JSON (values suppressed)",
        );
      }
      const parsed = z.record(z.string(), z.unknown()).safeParse(args);
      if (!parsed.success)
        throw new Error(
          "Model arguments must be an object (values suppressed)",
        );
      validateArguments(name, parsed.data);
      return { call, name, args: parsed.data };
    });
    // Preserve the assistant message, including structured calls, exactly as returned.
    messages.push(response.message);
    for (const { call, name, args } of selected) {
      signal.throwIfAborted();
      let result: Awaited<ReturnType<Client["callTool"]>>;
      try {
        result = await options.client.callTool(
          { name, arguments: args },
          {
            signal,
            timeout: REQUEST_TIMEOUT_MS,
          },
        );
      } catch {
        throw new Error(
          "Real MCP tool request failed/disconnected; outcome requires inspection, no retry (details suppressed)",
        );
      }
      const output = toolResult(result);
      calls.push({ tool: name, arguments: args, output, turn });
      console.log(
        JSON.stringify({
          event: "model.tool_call",
          tool: name,
          turn,
          outcome: result.isError ? "error" : "succeeded",
        }),
      );
      messages.push({ role: "tool", tool_call_id: call.id, content: output });
    }
  }
  throw new Error("Model exhausted bounded turn budget");
}
