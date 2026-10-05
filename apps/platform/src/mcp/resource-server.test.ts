import { expect, it, vi } from "vitest";
import app from "../../tests/integration/support/platform-request.js";

vi.mock("@vibeeasy/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vibeeasy/db")>()),
  createDb: () => {
    throw new Error("Rejected authentication must not open PostgreSQL");
  },
}));

const platformBase = "https://api.vibeeasy.dev";
const resource = `${platformBase}/mcp`;
const issuer = "https://auth.vibeeasy.dev";
const env = { MCP_RESOURCE_URL: resource, AUTH_ISSUER_URL: issuer };
const send = (
  token?: string,
  bindings: Parameters<typeof app.request>[2] = env as never,
) =>
  app.request(
    resource,
    {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
    bindings,
  );

it("publishes provider-owned metadata only at the canonical origin and path", async () => {
  const metadata = `${platformBase}/.well-known/oauth-protected-resource/mcp`;
  const response = await app.request(metadata, {}, env as never);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(await response.json()).toEqual({
    resource,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
  });
  const head = await app.request(metadata, { method: "HEAD" }, env as never);
  expect(head.status).toBe(200);
  expect(await head.text()).toBe("");
  for (const url of [
    `${platformBase}/.well-known/oauth-protected-resource`,
    `${platformBase}/.well-known/oauth-protected-resource/other`,
    "https://other.example.com/.well-known/oauth-protected-resource/mcp",
  ])
    expect((await app.request(url, {}, env as never)).status).toBe(404);
});

it("challenges missing/unknown tokens without asking for the entire scope catalogue", async () => {
  for (const token of [undefined, "unknown"]) {
    const response = await send(token, {
      ...env,
      AUTH: { validateToken: async () => null },
    } as never);
    expect(response.status).toBe(401);
    const challenge = response.headers.get("WWW-Authenticate");
    expect(challenge).toContain(
      `resource_metadata="${platformBase}/.well-known/oauth-protected-resource/mcp"`,
    );
    expect(challenge).not.toContain('scope="');
  }
});

it("returns 503 for an absent or unavailable Auth binding without leaking its error", async () => {
  for (const bindings of [
    env as never,
    {
      ...env,
      AUTH: {
        validateToken: async () => {
          throw new Error("private provider credentials");
        },
      },
    } as never,
  ]) {
    const response = await send("presented-token", bindings);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private provider credentials");
  }
});

it("refuses wrong audiences and expired validation results before database access", async () => {
  for (const validation of [
    { props: { userId: "actor" }, audience: "https://other.example.com/mcp" },
    { props: { userId: "actor" }, audience: resource, expiresAt: 1 },
  ]) {
    const validateToken = vi.fn(async () => validation);
    const response = await send("presented-token", {
      ...env,
      AUTH: { validateToken },
    } as never);
    expect(response.status).toBe(401);
    expect(validateToken).toHaveBeenCalledWith(resource, "presented-token");
  }
});

it("does not expose Auth protocol or credential routes", async () => {
  for (const path of [
    "/api/auth/jwks",
    "/api/auth/token",
    "/sign-in",
    "/consent",
    "/.well-known/oauth-authorization-server",
  ]) {
    expect(
      (await app.request(`${platformBase}${path}`, {}, env as never)).status,
    ).toBe(404);
  }
});
