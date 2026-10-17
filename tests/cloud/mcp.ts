import {
  Client,
  StreamableHTTPClientTransport,
  type Tool,
  UnauthorizedError,
} from "@modelcontextprotocol/client";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import type { CloudOAuthFlow } from "./oauth.js";

type JsonObject = Record<string, unknown>;

export class CloudMcpClient {
  private constructor(
    private readonly client: Client,
    private readonly transport: StreamableHTTPClientTransport,
  ) {}

  static async connect(
    baseUrl: string,
    accessToken: string,
    mode: "auto" | "legacy" = "auto",
  ) {
    const client = new Client(
      { name: "vibeeasy-cloud-acceptance", version: "1.0.0" },
      { versionNegotiation: { mode } },
    );
    const transport = new StreamableHTTPClientTransport(
      new URL("/mcp", baseUrl),
      {
        requestInit: {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
        onInsufficientScope: "throw",
      },
    );
    await client.connect(transport);
    return new CloudMcpClient(client, transport);
  }

  static async authorize(
    baseUrl: string,
    flow: CloudOAuthFlow,
    fetcher?: typeof fetch,
  ) {
    const url = new URL("/mcp", baseUrl);
    const initialClient = new Client(
      { name: "vibeeasy-cloud-acceptance", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
    );
    const initialTransport = new StreamableHTTPClientTransport(url, {
      authProvider: flow.provider,
      onInsufficientScope: "throw",
    });
    try {
      await initialClient.connect(initialTransport);
      throw new Error(
        "PRODUCT: unauthenticated MCP connection did not challenge",
      );
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) throw error;
    }

    const callbackUrl = await flow.completeAuthorization();
    await initialTransport.finishAuth(callbackUrl.searchParams);
    await initialClient.close().catch(() => {});

    const client = new Client(
      { name: "vibeeasy-cloud-acceptance", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
    );
    const transport = new StreamableHTTPClientTransport(url, {
      authProvider: flow.provider,
      onInsufficientScope: "throw",
      ...(fetcher ? { fetch: fetcher } : {}),
    });
    await client.connect(transport);
    return new CloudMcpClient(client, transport);
  }

  async listTools(): Promise<Tool[]> {
    return (await this.client.listTools()).tools;
  }

  instructions(): string {
    return this.client.getInstructions() ?? "";
  }

  async callTool(name: string, args: JsonObject): Promise<JsonObject> {
    const result = await this.callToolResult(name, args);
    const value = result.structuredContent;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(
        `PRODUCT: MCP tool ${name} returned no structured object`,
      );
    }
    if (name !== "workspace.exec") return value as JsonObject;
    // The cloud fixture asks for terminal command evidence explicitly. A short
    // start response is a receipt, never permission to submit the argv again.
    let observation = value as JsonObject;
    const executionId = observation.execution_id;
    const projectId = args.project_id;
    if (typeof executionId !== "string" || typeof projectId !== "string")
      return observation;
    let stdout = String(observation.stdout ?? "");
    let stderr = String(observation.stderr ?? "");
    let truncated = observation.truncated === true;
    let outputFailure = observation.output_failure === true;
    let delayMs = 1_000;
    const deadlineMs =
      Date.now() + DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs + 30_000;
    while (
      (observation.status === "running" ||
        observation.status === "saturated") &&
      Date.now() < deadlineMs
    ) {
      if (observation.status === "saturated")
        await new Promise((resolve) =>
          setTimeout(resolve, Number(observation.retry_after_ms ?? delayMs)),
        );
      const previous = observation;
      const next = await this.callToolResult("workspace.execution.inspect", {
        project_id: projectId,
        execution_id: executionId,
        stdout_cursor: Number(observation.stdout_cursor ?? 0),
        stderr_cursor: Number(observation.stderr_cursor ?? 0),
        wait_ms: delayMs,
      });
      if (
        !next.structuredContent ||
        typeof next.structuredContent !== "object" ||
        Array.isArray(next.structuredContent)
      )
        throw new Error(
          "PRODUCT: command inspection returned no structured result",
        );
      observation = next.structuredContent as JsonObject;
      stdout += String(observation.stdout ?? "");
      stderr += String(observation.stderr ?? "");
      truncated ||= observation.truncated === true;
      outputFailure ||= observation.output_failure === true;
      const changed =
        observation.stdout_cursor !== previous.stdout_cursor ||
        observation.stderr_cursor !== previous.stderr_cursor ||
        observation.command_status !== previous.command_status ||
        observation.status !== previous.status;
      delayMs = changed ? 1_000 : Math.min(delayMs * 2, 10_000);
    }
    return {
      ...observation,
      stdout,
      stderr,
      truncated,
      output_failure: outputFailure,
    };
  }

  async callToolResult(name: string, args: JsonObject) {
    const result = await this.client.callTool(
      { name, arguments: args },
      // Retain the existing 30s transport margin above the product operation clock.
      {
        timeout:
          DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs + 30_000,
      },
    );
    if (result.isError) {
      throw new Error(
        `PRODUCT: MCP tool ${name} reported an error: ${JSON.stringify(result.content)}`,
      );
    }
    return result;
  }

  async close(): Promise<void> {
    try {
      await this.transport.terminateSession();
    } finally {
      await this.client.close();
    }
  }
}
