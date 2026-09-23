import {
  Client,
  StreamableHTTPClientTransport,
  type Tool,
} from "@modelcontextprotocol/client";

type JsonObject = Record<string, unknown>;

export class CloudMcpClient {
  private constructor(
    private readonly client: Client,
    private readonly transport: StreamableHTTPClientTransport,
  ) {}

  static async connect(baseUrl: string, accessToken: string) {
    const client = new Client(
      { name: "vibeeasy-cloud-acceptance", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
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

  async listTools(): Promise<Tool[]> {
    return (await this.client.listTools()).tools;
  }

  async callTool(name: string, args: JsonObject): Promise<JsonObject> {
    const result = await this.client.callTool(
      { name, arguments: args },
      { timeout: 120_000 },
    );
    if (result.isError) {
      throw new Error(
        `PRODUCT: MCP tool ${name} reported an error: ${JSON.stringify(result.content)}`,
      );
    }
    const value = result.structuredContent;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(
        `PRODUCT: MCP tool ${name} returned no structured object`,
      );
    }
    return value as JsonObject;
  }

  async close(): Promise<void> {
    try {
      await this.transport.terminateSession();
    } finally {
      await this.client.close();
    }
  }
}
