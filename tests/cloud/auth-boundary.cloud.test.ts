import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";

const config = cloudTestConfig();
const runId = createRunId();
describe("real-cloud auth and platform worker boundary", () => {
  it("proves cross-origin OAuth token issuance and platform MCP/REST actor resolution", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
      // 1. Verify health on both workers
      const authHealth = await fetch(new URL("/health", config.authUrl));
      expect(authHealth.status).toBe(200);

      const platformHealth = await fetch(
        new URL("/health", config.platformUrl),
      );
      expect(platformHealth.status).toBe(200);

      // 2. Platform exposes RFC 9470/9728 OAuth protected resource metadata pointing to Auth Worker
      const metadataResponse = await fetch(
        new URL("/.well-known/oauth-protected-resource", config.platformUrl),
      );
      expect(metadataResponse.status).toBe(200);
      const metadata = (await metadataResponse.json()) as {
        resource: string;
        authorization_servers: string[];
        scopes_supported: string[];
      };
      expect(metadata.resource).toBe(
        new URL("/mcp", config.platformUrl).toString(),
      );
      expect(metadata.authorization_servers).toContain(
        new URL("/api/auth", config.authUrl).toString(),
      );
      expect(metadata.scopes_supported).toContain("workspace:read");

      // 3. Unauthenticated request to /mcp challenges with WWW-Authenticate header
      const mcpChallenge = await fetch(new URL("/mcp", config.platformUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", method: "tools/list", id: 1 }),
      });
      expect(mcpChallenge.status).toBe(401);
      const authHeader = mcpChallenge.headers.get("www-authenticate");
      expect(authHeader).toBeTruthy();
      expect(authHeader).toContain("Bearer");

      // 4. Sign up and mint token via Auth Worker
      const oauth = await CloudOAuthFlow.create(config.authUrl, runId);
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const identity = oauth.identity();
      world.userEmail = identity.email;

      // 5. Connect MCP client to Platform Worker using Auth Worker-minted access token
      const tools = await world.client.listTools();
      expect(tools.length).toBeGreaterThan(0);
      expect(tools.some((t) => t.name === "apps.create")).toBe(true);

      // 6. Direct REST call to Platform Worker with session cookie validates through Auth Worker
      const workspace = await world.postgres.createPersonalWorkspace(
        identity.email,
        runId,
      );
      world.workspaceId = workspace.internalId;

      const listAppsResponse = await fetch(
        new URL(
          `/v1/apps?workspace_id=${workspace.publicId}`,
          config.platformUrl,
        ),
        {
          headers: {
            Cookie: identity.sessionCookie,
          },
        },
      );
      expect(listAppsResponse.status).toBe(200);
      const appsData = (await listAppsResponse.json()) as { data: unknown[] };
      expect(Array.isArray(appsData.data)).toBe(true);
    });
  });
});
