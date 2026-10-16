import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { agentScopes } from "@vibeeasy/contracts";
import { beforeAll, describe, expect, inject, it } from "vitest";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp/instructions.js";
import app from "./support/platform-request.js";

describe("MCP Server Operating Instructions (Task 64)", () => {
  const authBase = "http://localhost:8788";
  const platformBase = "http://localhost:8787";
  const resource = `${platformBase}/mcp`;
  const issuer = authBase;

  let token: string;
  let env: never;

  beforeAll(async () => {
    env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      BETTER_AUTH_URL: authBase,
      AUTH_ISSUER_URL: issuer,
      MCP_RESOURCE_URL: resource,
      AUTH: {
        // Narrow Auth capability fixture; real split-worker proof lives in mcp-auth.
        validateToken: async (audience: string, presented: string) =>
          presented === token
            ? {
                props: { userId: "instructions-user" },
                audience,
                scope: [...agentScopes],
              }
            : null,
        fetch: async () => {
          return new Response("Not found", { status: 404 });
        },
      },
    } as never;

    token = "owned-mcp-capability-fixture";
  });

  it("serves standard instructions via server/discover to official v2 client pinned to 2026-07-28", async () => {
    const transport = new StreamableHTTPClientTransport(new URL(resource), {
      fetch: async (input, init) => {
        return app.request(input as RequestInfo, init, env);
      },
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });

    const client = new Client(
      { name: "vibeeasy-agent-client", version: "1.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );

    try {
      await client.connect(transport);
      // 1. Modern protocol negotiation verified
      expect(client.getProtocolEra()).toBe("modern");
      expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");

      // 2. Discover result contains instructions
      const discoverResult = client.getDiscoverResult();
      expect(discoverResult).toBeDefined();
      expect(discoverResult?.supportedVersions).toContain("2026-07-28");
      expect(discoverResult?.capabilities).toBeDefined();
      expect(discoverResult?.instructions).toBe(MCP_SERVER_INSTRUCTIONS);

      // 3. Client getInstructions() returns the server instructions
      expect(client.getInstructions()).toBe(MCP_SERVER_INSTRUCTIONS);

      // 4. Repeated discover() call returns identical instructions
      const directDiscover = await client.discover();
      expect(directDiscover.instructions).toBe(MCP_SERVER_INSTRUCTIONS);

      // 5. Tools can be listed on the modern connection
      const toolList = await client.listTools();
      expect(toolList.tools.length).toBeGreaterThanOrEqual(14);
      const encoder = new TextEncoder();
      let totalDescriptionBytes = 0;
      for (const tool of toolList.tools) {
        if (tool.description) {
          totalDescriptionBytes += encoder.encode(tool.description).byteLength;
        }
      }
      expect(totalDescriptionBytes).toBeGreaterThan(500);

      // Measure the actual SDK discover result, including JSON framing overhead.
      if (!discoverResult)
        throw new Error("Expected discoverResult to be defined");
      const instructionsBytes = encoder.encode(
        discoverResult.instructions ?? "",
      ).byteLength;
      const fullDiscoverBytes = encoder.encode(
        JSON.stringify(discoverResult),
      ).byteLength;
      const discoverWithoutInstructionsBytes = encoder.encode(
        JSON.stringify({ ...discoverResult, instructions: undefined }),
      ).byteLength;
      expect(instructionsBytes).toBe(
        encoder.encode(MCP_SERVER_INSTRUCTIONS).byteLength,
      );
      expect(fullDiscoverBytes - discoverWithoutInstructionsBytes).toBeLessThan(
        2048,
      );
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("serves operating instructions through supported stateless legacy initialize", async () => {
    // Task 172 enabled the SDK's stateless compatibility on the same verifier/factory.
    const response = await app.request(
      resource,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "legacy-client", version: "1.0.0" },
          },
        }),
      },
      env,
    );

    expect(response.status).toBe(200);
    // The pinned stateless handler returns an SSE message for this Accept framing.
    const data = (await response.text())
      .split("\n")
      .find((line) => line.startsWith("data: "));
    if (!data) throw new Error("Missing legacy initialization result");
    const initialized = JSON.parse(data.slice(6)) as {
      result: {
        instructions: string;
        serverInfo: { name: string; title: string };
      };
    };
    expect(initialized.result.instructions).toBe(MCP_SERVER_INSTRUCTIONS);
    expect(initialized.result.serverInfo).toMatchObject({
      name: "vibeeasy",
      title: "VibeEasy",
    });
  });
});
