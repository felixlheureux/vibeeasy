import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { chromium } from "@playwright/test";
import { newUuidV7 } from "@vibeeasy/contracts";
import {
  createBetaAdmission,
  createDb,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import authApp from "../../../auth/src/index.js";

// No Sandbox operation is used: only the existing Platform verifier and read tools.
vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import platformApp from "../../src/index.js";

const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const email = `oauth-browser-${newUuidV7()}@example.invalid`;
const signupEmail = `oauth-signup-${newUuidV7()}@example.invalid`;
const deniedEmail = `oauth-denied-${newUuidV7()}@example.invalid`;
const password = "a-long-browser-test-password";
const callback = "https://oauth-client.example.invalid/callback";
const resource = "http://localhost:8787/mcp";
let base: string;
let env: Parameters<typeof authApp.request>[2];
const ownedClients: string[] = [];
const observations: {
  path: string;
  origin: string | undefined;
  referer: string | undefined;
  status: number;
}[] = [];
const server = createServer(async (incoming, outgoing) => {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (value)
        headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    }
    const response = await authApp.request(
      new Request(new URL(incoming.url ?? "/", base), {
        method: incoming.method,
        headers,
        ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
      }),
      {},
      env,
    );
    const path = new URL(incoming.url ?? "/", base).pathname;
    if (
      incoming.method === "POST" &&
      ["/sign-in", "/sign-up", "/consent"].includes(path)
    ) {
      observations.push({
        path,
        origin: incoming.headers.origin,
        referer: incoming.headers.referer,
        status: response.status,
      });
    }
    const responseHeaders = Object.fromEntries(response.headers);
    outgoing.writeHead(response.status, {
      ...responseHeaders,
      "set-cookie": response.headers.getSetCookie(),
    });
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end("Local Auth fixture failed");
  }
});

async function request(path: string, init: RequestInit = {}) {
  return authApp.request(`${base}${path}`, init, env);
}

describe("rendered Auth OAuth forms and secret-post resource acceptance", () => {
  beforeAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      BETTER_AUTH_URL: base,
      BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
      MCP_RESOURCE_URL: resource,
    } as never;
    await createBetaAdmission(db, { email });
    await createBetaAdmission(db, { email: signupEmail });
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Browser OAuth fixture", email, password }),
    });
    expect(signup.status).toBe(200);
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    if (ownedClients.length)
      await db
        .delete(schema.oauthClient)
        .where(inArray(schema.oauthClient.clientId, ownedClients));
    for (const actorEmail of [email, signupEmail, deniedEmail]) {
      const user = await db.query.user.findFirst({
        where: eq(schema.user.email, actorEmail),
      });
      if (user) {
        const workspace = await resolveUserWorkspace(db, user.id);
        if (workspace)
          await db
            .delete(schema.workspaces)
            .where(eq(schema.workspaces.id, workspace.id));
        await db.delete(schema.user).where(eq(schema.user.id, user.id));
      }
      await db
        .delete(schema.betaAdmissions)
        .where(eq(schema.betaAdmissions.email, actorEmail));
    }
    await db.$client.end();
  });

  it("submits native login/consent, preserves signed parameters, and validates secret-post tokens on Platform", async () => {
    const registration = await request("/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Owned hosted callback",
        redirect_uris: [callback],
        token_endpoint_auth_method: "client_secret_post",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        scope: "projects:read workspace:read offline_access",
      }),
    });
    expect(registration.status).toBe(201);
    const client = (await registration.json()) as {
      client_id: string;
      client_secret: string;
    };
    ownedClients.push(client.client_id);
    const browser = await chromium.launch({ headless: true });
    try {
      // Isolated contexts ensure each case really visits login and consent.
      async function journey(
        decision: "approve" | "deny",
        offline = false,
        forceConsent = true,
        signup: "none" | "admitted" | "denied" = "none",
      ) {
        const context = await browser.newContext();
        try {
          const page = await context.newPage();
          let formActionViolation = false;
          page.on("console", (message) => {
            if (message.text().includes("form-action"))
              formActionViolation = true;
          });
          let callbackUrl: URL | undefined;
          let callbackReferrer: string | undefined;
          await page.route(`${callback}**`, async (route) => {
            callbackUrl = new URL(route.request().url());
            callbackReferrer = route.request().headers().referer;
            await route.fulfill({
              contentType: "text/html",
              body: "<h1>Owned callback reached</h1>",
            });
          });
          const verifier =
            `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
          const state = `${"synthetic-state-&=+%/雪".repeat(150)}-end`;
          const query = new URLSearchParams({
            ...(forceConsent ? { prompt: "consent" } : {}),
            response_type: "code",
            client_id: client.client_id,
            redirect_uri: callback,
            scope: `projects:read workspace:read${offline ? " offline_access" : ""}`,
            state,
            code_challenge: createHash("sha256")
              .update(verifier)
              .digest("base64url"),
            code_challenge_method: "S256",
            resource,
          });
          await page.goto(`${base}/api/auth/oauth2/authorize?${query}`);
          expect(new URL(page.url()).pathname).toBe("/sign-in");
          const signed = await page
            .locator('input[name="oauth_query"]')
            .inputValue();
          const signedNames = new URLSearchParams(signed).getAll("ba_param");
          expect(signedNames.length).toBeGreaterThan(1);
          if (signup !== "none") {
            for (const link of ["Sign up", "Sign in", "Sign up"]) {
              await page.getByRole("link", { name: link, exact: true }).click();
              expect(
                await page.locator('input[name="oauth_query"]').inputValue(),
              ).toBe(signed);
            }
            expect(
              await page.locator('input:not([type="hidden"])').count(),
            ).toBe(2);
            await page
              .getByLabel("Email")
              .fill(signup === "admitted" ? signupEmail : deniedEmail);
            await page
              .getByLabel("Password")
              .fill(signup === "admitted" ? "short" : password);
            await page
              .getByRole("button", { name: "Create Account", exact: true })
              .click();
            await page.getByRole("alert").waitFor();
            expect(
              await page.locator('input[name="oauth_query"]').inputValue(),
            ).toBe(signed);
            expect(await page.getByLabel("Password").inputValue()).toBe("");
            if (signup === "denied") {
              expect(callbackUrl).toBeUndefined();
              expect(new URL(page.url()).pathname).toBe("/sign-up");
              expect(
                (await context.cookies()).some((cookie) =>
                  cookie.name.includes("session_token"),
                ),
              ).toBe(false);
              return { code: "", error: "admission_denied", verifier };
            }
            await page.getByLabel("Email").fill(signupEmail);
            await page.getByLabel("Password").fill(password);
            await page
              .getByRole("button", { name: "Create Account", exact: true })
              .click();
          } else {
            // Error redisplay must retain both the envelope and the effective policy.
            await page.getByLabel("Email").fill(email);
            await page.getByLabel("Password").fill("wrong-password");
            await page
              .getByRole("button", { name: "Sign in", exact: true })
              .click();
            await page.waitForLoadState();
            expect(observations.at(-1)).toMatchObject({
              origin: base,
              status: 200,
            });
            await page.getByRole("alert").waitFor();
            expect(
              await page.locator('input[name="oauth_query"]').inputValue(),
            ).toBe(signed);
            await page.getByLabel("Email").fill(email);
            await page.getByLabel("Password").fill(password);
            await page
              .getByRole("button", { name: "Sign in", exact: true })
              .click();
          }
          if (forceConsent) {
            await page
              .getByRole("heading", { name: "Authorize access" })
              .waitFor();
            if (signup === "admitted") {
              // Inspection after account creation finds the real session; no repeated signup.
              await page.goto(`${base}/sign-in?${signed}`);
              expect(await page.getByLabel("Email").count()).toBe(0);
              await page
                .getByRole("button", { name: "Continue", exact: true })
                .click();
              await page
                .getByRole("heading", { name: "Authorize access" })
                .waitFor();
            }
            const consentQuery = new URLSearchParams(
              await page.locator('input[name="oauth_query"]').inputValue(),
            );
            expect(consentQuery.get("state")).toBe(state);
            expect(consentQuery.getAll("ba_param")).toEqual(signedNames);
            const cookie = (await context.cookies()).find((value) =>
              value.name.includes("session_token"),
            );
            expect(cookie?.httpOnly).toBe(true);
            expect(cookie?.domain).toBe("127.0.0.1");
            await page
              .getByRole("button", {
                name: decision === "approve" ? "Approve" : "Deny",
                exact: true,
              })
              .click();
          }
          try {
            await page
              .getByRole("heading", { name: "Owned callback reached" })
              .waitFor({ timeout: 5000 });
          } catch {
            throw new Error(
              `Callback navigation failed: consent HTTP ${observations.at(-1)?.status}; form-action violation=${formActionViolation}`,
            );
          }
          expect(formActionViolation).toBe(false);
          expect(callbackUrl?.searchParams.get("state")).toBe(state);
          expect(callbackReferrer).toBe(`${base}/`);
          expect(callbackUrl?.searchParams.get("iss")).toBe(`${base}/api/auth`);
          return {
            code: callbackUrl?.searchParams.get("code") ?? "",
            error: callbackUrl?.searchParams.get("error"),
            verifier,
          };
        } finally {
          await context.close();
        }
      }
      expect((await journey("approve", false, true, "denied")).error).toBe(
        "admission_denied",
      );
      const signedUp = await journey("approve", false, true, "admitted");
      expect(Boolean(signedUp.code)).toBe(true);
      const signupUser = await db.query.user.findFirst({
        where: eq(schema.user.email, signupEmail),
      });
      if (!signupUser) throw new Error("Signup account missing");
      expect(await resolveUserWorkspace(db, signupUser.id)).toBeTruthy();
      const denied = await journey("deny");
      expect(denied.error).toBe("access_denied");
      expect(denied.code).toBe("");
      const approved = await journey("approve");
      expect(Boolean(approved.code)).toBe(true);
      const exchange = (fields: Record<string, string>) =>
        request("/api/auth/oauth2/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: client.client_id,
            client_secret: client.client_secret,
            code: approved.code,
            code_verifier: approved.verifier,
            redirect_uri: callback,
            resource,
            ...fields,
          }),
        });
      const invalidExchanges: Record<string, string>[] = [
        { client_secret: "wrong-secret" },
        { client_secret: "" },
        { code_verifier: "wrong-verifier" },
        { code_verifier: "" },
        { redirect_uri: "https://oauth-client.example.invalid/other" },
        { resource: "https://other.example.invalid/mcp" },
      ];
      for (const fields of invalidExchanges) {
        const fresh = await journey("approve");
        expect(
          (
            await exchange({
              code: fresh.code,
              code_verifier: fresh.verifier,
              ...fields,
            })
          ).ok,
        ).toBe(false);
      }
      const signupExchange = await exchange({
        code: signedUp.code,
        code_verifier: signedUp.verifier,
      });
      expect(signupExchange.status).toBe(200);
      const signupToken = (await signupExchange.json()) as {
        access_token: string;
      };
      const exchanged = await exchange({});
      expect(exchanged.status).toBe(200);
      const token = (await exchanged.json()) as {
        access_token: string;
        refresh_token?: string;
      };
      expect(token.refresh_token).toBeUndefined();
      expect((await exchange({})).ok).toBe(false); // consumed code: inspect, never replay
      const platformEnv = {
        ...env,
        AUTH_ISSUER_URL: `${base}/api/auth`,
        AUTH_JWKS_URL: `${base}/api/auth/jwks`,
      } as never;
      const call = (method: string, params: object = {}) =>
        platformApp.request(
          resource,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${signupToken.access_token}`,
              "Content-Type": "application/json",
              Accept: "application/json, text/event-stream",
              "MCP-Protocol-Version": "2026-07-28",
              "MCP-Method": method,
              ...("name" in params ? { "MCP-Name": String(params.name) } : {}),
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method,
              params: {
                ...params,
                _meta: {
                  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                  "io.modelcontextprotocol/clientCapabilities": {},
                },
              },
            }),
          },
          platformEnv,
        );
      expect((await call("tools/list")).status).toBe(200);
      // Hosted clients still use the initialize handshake without modern envelopes.
      const legacyCall = (
        method: string,
        params: object = {},
        authorized = true,
      ) =>
        platformApp.request(
          resource,
          {
            method: "POST",
            headers: {
              ...(authorized
                ? { Authorization: `Bearer ${signupToken.access_token}` }
                : {}),
              "Content-Type": "application/json",
              Accept: "application/json, text/event-stream",
              "MCP-Protocol-Version": "2025-06-18",
            },
            body: JSON.stringify({ jsonrpc: "2.0", id: 2, method, params }),
          },
          platformEnv,
        );
      const legacyResult = async (response: Response) => {
        expect(response.status).toBe(200);
        const body = await response.text();
        if (
          response.headers.get("Content-Type")?.includes("text/event-stream")
        ) {
          const data = body
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!data) throw new Error("Expected a completed MCP SSE response");
          return JSON.parse(data.slice(6));
        }
        return JSON.parse(body);
      };
      expect((await legacyCall("initialize", {}, false)).status).toBe(401);
      expect(
        (
          await platformApp.request(
            resource,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${signupToken.access_token}`,
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream",
                "MCP-Protocol-Version": "2026-07-28",
              },
              body: JSON.stringify({
                jsonrpc: "2.0",
                id: 2,
                method: "tools/list",
                params: {},
              }),
            },
            platformEnv,
          )
        ).status,
      ).toBe(400); // malformed modern framing must not fall back
      expect(
        await legacyResult(
          await legacyCall("initialize", {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "hosted-client-fixture", version: "1.0.0" },
          }),
        ),
      ).toMatchObject({
        result: {
          protocolVersion: "2025-06-18",
          serverInfo: { name: "vibeeasy", title: "VibeEasy" },
        },
      });
      expect(await legacyResult(await legacyCall("tools/list"))).toMatchObject({
        result: {
          tools: expect.arrayContaining([
            expect.objectContaining({ name: "projects.list" }),
          ]),
        },
      });
      expect(
        await legacyResult(
          await legacyCall("tools/call", {
            name: "projects.list",
            arguments: {},
          }),
        ),
      ).toMatchObject({ result: { content: expect.any(Array) } });
      expect(
        await legacyResult(
          await legacyCall("tools/call", {
            name: "projects.create",
            arguments: { name: "Denied" },
          }),
        ),
      ).toMatchObject({
        result: {
          isError: true,
          content: [
            { text: "access token is missing required scope: projects:write" },
          ],
        },
      });
      const read = await call("tools/call", {
        name: "projects.list",
        arguments: {},
      });
      expect(read.status).toBe(200);
      expect(
        ((await read.json()) as { result: { isError?: boolean } }).result
          .isError,
      ).not.toBe(true);
      const write = await call("tools/call", {
        name: "projects.create",
        arguments: { name: "Denied" },
      });
      expect(await write.json()).toMatchObject({
        result: {
          isError: true,
          content: [
            { text: "access token is missing required scope: projects:write" },
          ],
        },
      });
      // An existing grant may return directly from native login to the callback.
      const resumed = await journey("approve", false, false);
      expect(Boolean(resumed.code)).toBe(true);
      expect(
        (
          await exchange({
            code: resumed.code,
            code_verifier: resumed.verifier,
          })
        ).status,
      ).toBe(200);
      const refreshJourney = await journey("approve", true);
      const refreshExchange = await exchange({
        code: refreshJourney.code,
        code_verifier: refreshJourney.verifier,
      });
      expect(refreshExchange.status).toBe(200);
      const refreshToken = (await refreshExchange.json()) as {
        refresh_token: string;
      };
      expect(Boolean(refreshToken.refresh_token)).toBe(true);
      const refreshed = await request("/api/auth/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: client.client_id,
          client_secret: client.client_secret,
          refresh_token: refreshToken.refresh_token,
          resource,
        }),
      });
      expect(refreshed.status).toBe(200);
      expect(observations.length).toBe(34);
      for (const observation of observations) {
        expect(observation.origin).toBe(base);
        expect(observation.referer).toBe(`${base}/`);
        expect(observation.status).toBeLessThan(400);
      }
    } finally {
      await browser.close();
    }
  }, 60_000);
});
