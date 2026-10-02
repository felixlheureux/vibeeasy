import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { agentScopes } from "@vibeeasy/contracts";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, inject, it, vi } from "vitest";
import { MCP_SERVER_INSTRUCTIONS } from "../../src/mcp/instructions.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../../src/index.js";

describe("MCP Server Operating Instructions (Task 64)", () => {
  const authBase = "http://localhost:8788";
  const platformBase = "http://localhost:8787";
  const resource = `${platformBase}/mcp`;
  const issuer = `${authBase}/api/auth`;
  const jwksUrl = `${authBase}/api/auth/jwks`;

  let token: string;
  let env: never;

  beforeAll(async () => {
    const keyPair = await generateKeyPair("RS256");
    const publicJwk = await exportJWK(keyPair.publicKey);
    publicJwk.kid = "test-mcp-inst-key";
    publicJwk.alg = "RS256";
    publicJwk.use = "sig";
    const jwksResponse = { keys: [publicJwk] };

    env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      BETTER_AUTH_URL: authBase,
      AUTH_ISSUER_URL: issuer,
      AUTH_JWKS_URL: jwksUrl,
      MCP_RESOURCE_URL: resource,
      AUTH: {
        fetch: async (req: Request | string | URL) => {
          const urlStr =
            typeof req === "string"
              ? req
              : req instanceof URL
                ? req.toString()
                : (req as Request).url;
          if (urlStr === jwksUrl) {
            return new Response(JSON.stringify(jwksResponse), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          return new Response("Not found", { status: 404 });
        },
      },
    } as never;

    token = await new SignJWT({
      sub: "usr_01933f7b687e7c59a29d54188078f111",
      scope: agentScopes.join(" "),
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-mcp-inst-key" })
      .setIssuer(issuer)
      .setAudience(resource)
      .setExpirationTime("1h")
      .sign(keyPair.privateKey);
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

    await client.connect(transport);

    try {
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
    } finally {
      await client.close().catch(() => {});
    }
  });

  it("ensures instructions are static, bounded, and satisfy required AX guidance rules", () => {
    const encoder = new TextEncoder();
    const instructionBytes = encoder.encode(MCP_SERVER_INSTRUCTIONS).byteLength;

    // Budget: instructions must be concise and under 2KB
    expect(instructionBytes).toBeLessThanOrEqual(2048);
    expect(instructionBytes).toBeGreaterThan(500);

    // Required cross-tool guidance concepts
    expect(MCP_SERVER_INSTRUCTIONS).toContain("projects.search");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("projects.list");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("project_id");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.read");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.edit");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.write");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.exec");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.checkpoint");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("edit.context_not_found");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("edit.context_ambiguous");

    // Forbidden provider and internal concepts
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("vibeeasy/dev");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("main branch");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Sandbox");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("container");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Hyperdrive");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Workers for Platforms");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("D1 database");
  });

  it("serves operating instructions through supported stateless legacy initialize", async () => {
    // Task 172 enabled the SDK's stateless compatibility on the same verifier/factory.
    const response = await app.request(
      "/mcp",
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

  it("records baseline tool inventory footprint and discovery context delta", async () => {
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
      { name: "vibeeasy-metrics-client", version: "1.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );

    await client.connect(transport);

    try {
      const toolList = await client.listTools();
      const toolCount = toolList.tools.length;

      let totalDescriptionBytes = 0;
      for (const tool of toolList.tools) {
        if (tool.description) {
          totalDescriptionBytes += new TextEncoder().encode(
            tool.description,
          ).byteLength;
        }
      }

      const discoverResult = client.getDiscoverResult();
      expect(discoverResult).toBeDefined();
      if (!discoverResult)
        throw new Error("Expected discoverResult to be defined");
      const encoder = new TextEncoder();
      const instructionsBytes = encoder.encode(
        discoverResult.instructions ?? "",
      ).byteLength;
      const fullDiscoverBytes = encoder.encode(
        JSON.stringify(discoverResult),
      ).byteLength;
      const discoverWithoutInstructionsBytes = encoder.encode(
        JSON.stringify({
          ...discoverResult,
          instructions: undefined,
        }),
      ).byteLength;

      // Assertions on tool inventory
      expect(toolCount).toBeGreaterThanOrEqual(14);
      expect(totalDescriptionBytes).toBeGreaterThan(500);

      // Context budget: instructions delta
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
});
