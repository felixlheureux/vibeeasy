import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  coordinates,
  installation,
  PLUGIN_ID,
  preflight,
  target,
  verifyPluginResult,
} from "./llm-mcp/oauth-host.js";

const project = {
  id: formatProjectId(newUuidV7()),
  object: "project",
  name: "Synthetic acceptance",
  slug: "synthetic",
  created_at: "2026-10-02",
  updated_at: "2026-10-02",
  last_activity_at: "2026-10-02",
};
const result = { projects: [project], has_more: false };
const call = {
  type: "tool_call",
  tool: "projects.list",
  arguments: {},
  output: JSON.stringify({ structuredContent: result }),
  provider_info: { type: "plugin", plugin_id: PLUGIN_ID },
};

describe("LM Studio OAuth host evidence", () => {
  it("installs only the canonical development URL, without authorization injection", () => {
    const setup = installation();
    expect(setup.config.mcpServers["vibeeasy-development"]).toEqual({
      url: coordinates.mcpResourceUrl,
    });
    expect(
      JSON.parse(
        Buffer.from(
          new URL(setup.link).searchParams.get("config") ?? "",
          "base64",
        ).toString(),
      ),
    ).toEqual({ url: coordinates.mcpResourceUrl });
    expect(target.environment).toBe("development");
  });
  it("requires native plugin calls and canonical structured results, ignoring prose", () => {
    expect(
      verifyPluginResult({
        output: [call, { type: "message", content: "SECRET" }],
      }),
    ).toEqual([result]);
    expect(
      verifyPluginResult({
        output: [{ ...call, output: JSON.stringify(result) }],
      }),
    ).toEqual([result]);
    for (const output of [
      [{ type: "message", content: "It worked SECRET" }],
      [call, { type: "invalid_tool_call", reason: "SECRET" }],
      [{ ...call, provider_info: { type: "ephemeral_mcp" } }],
      [{ ...call, tool: "projects.rename" }],
      [{ ...call, arguments: { workspace_id: "SECRET" } }],
      [
        {
          ...call,
          output: JSON.stringify({ isError: true, content: "SECRET" }),
        },
      ],
      [{ ...call, output: "SECRET" }],
      [{ ...call, output: JSON.stringify({ projects: [], has_more: false }) }],
      [
        {
          ...call,
          output: JSON.stringify({ ...result, projects: [project, project] }),
        },
      ],
      Array.from({ length: 9 }, () => call),
    ]) {
      expect(() => verifyPluginResult({ output })).toThrow();
      try {
        verifyPluginResult({ output });
      } catch (error) {
        expect(String(error)).not.toContain("SECRET");
      }
    }
  });
  it("fails closed on challenge/issuer drift without following untrusted metadata coordinates", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url === coordinates.mcpResourceUrl)
        return new Response(null, {
          status: 401,
          headers: {
            "www-authenticate": `Bearer resource_metadata="${target.platformUrl}/.well-known/oauth-protected-resource/mcp"`,
          },
        });
      if (url.includes("oauth-protected-resource"))
        return Response.json({
          resource: coordinates.mcpResourceUrl,
          authorization_servers: [coordinates.authIssuerUrl],
        });
      return Response.json({
        issuer: coordinates.authIssuerUrl,
        authorization_endpoint: `${target.authUrl}/api/auth/oauth2/authorize`,
        token_endpoint: `${target.authUrl}/api/auth/oauth2/token`,
        registration_endpoint: `${target.authUrl}/oauth2/register`,
      });
    });
    expect(await preflight(fetcher)).toEqual({
      challenge: 401,
      registration_advertised: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    const wrongIssuer = vi.fn(async (url: string) => {
      if (url.includes("oauth-authorization-server"))
        return Response.json({
          issuer: "https://unexpected.invalid",
          authorization_endpoint: "https://unexpected.invalid/authorize",
          token_endpoint: "https://unexpected.invalid/token",
        });
      return fetcher(url);
    });
    await expect(preflight(wrongIssuer)).rejects.toThrow("canonical issuer");
    expect(
      wrongIssuer.mock.calls.every(
        ([url]) => !url.includes("unexpected.invalid"),
      ),
    ).toBe(true);

    const unexpected = vi.fn(
      async () => new Response("SECRET", { status: 200 }),
    );
    await expect(preflight(unexpected)).rejects.toThrow("challenge");
    expect(unexpected).toHaveBeenCalledTimes(1);
  });
});
