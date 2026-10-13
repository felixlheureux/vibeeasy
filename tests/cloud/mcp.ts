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
    return value as JsonObject;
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
