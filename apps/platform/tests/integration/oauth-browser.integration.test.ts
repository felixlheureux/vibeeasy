import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { chromium } from "@playwright/test";
import { newUuidV7 } from "@vibeeasy/contracts";
import {
  createBetaAdmission,
  createConnectedDatabase,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { z } from "zod";
import { CloudOAuthFlow } from "../../../../tests/cloud/oauth.js";
import { PostgresFixture } from "../../../../tests/cloud/providers/postgres.js";
import { startOAuthWorker } from "../../../auth/tests/support/oauth-worker.js";

const dbHandle = await createConnectedDatabase({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const db = dbHandle.db;
const email = `oauth-browser-${newUuidV7()}@example.invalid`;
const signupEmail = `oauth-signup-${newUuidV7()}@example.invalid`;
const deniedEmail = `oauth-denied-${newUuidV7()}@example.invalid`;
const password = "a-long-browser-test-password";
const callback = "https://oauth-client.example.invalid/callback";
const resource = "http://localhost:8787/mcp";
let base: string;
let worker: Awaited<ReturnType<typeof startOAuthWorker>>;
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
    const response = await worker.dispatchFetch(
      new URL(incoming.url ?? "/", base).href,
      {
        method: incoming.method,
        headers: Object.fromEntries(headers),
        ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
        redirect: "manual",
      },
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

async function request(
  path: string,
  init: Parameters<typeof worker.dispatchFetch>[1] = {},
) {
  return worker.dispatchFetch(`${base}${path}`, {
    ...init,
    redirect: "manual",
  });
}

describe("rendered Auth OAuth forms and secret-post resource acceptance", () => {
  beforeAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    worker = await startOAuthWorker(inject("databaseUrl"), base);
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
    await worker?.dispose();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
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
    await dbHandle.close();
  });

  it("runs the deployed acceptance fixture through provider DCR, native consent and code exchange", async () => {
    const postgres = new PostgresFixture({
      databaseUrl: inject("databaseUrl"),
      destructiveTestsAllowed: true,
    });
    let ownedEmail: string | undefined;
    let ownedWorkspace: string | undefined;
    try {
      const flow = await CloudOAuthFlow.create(
        base,
        "oauth-cloud-fixture",
        postgres,
        (email) => {
          ownedEmail = email;
        },
      );
      ownedWorkspace = (await postgres.personalWorkspace(flow.email))
        .internalId;
      const client = flow.provider.clientInformation();
      const verifier = "c".repeat(43);
      flow.provider.saveCodeVerifier(verifier);
      const authorization = new URL("/authorize", base);
      authorization.search = new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: flow.provider.redirectUrl,
        response_type: "code",
        scope: flow.provider.clientMetadata.scope ?? "",
        resource,
        state: flow.provider.state(),
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      }).toString();
      flow.provider.redirectToAuthorization(authorization);
      const callbackUrl = await flow.completeAuthorization();
      const exchanged = await request("/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          redirect_uri: flow.provider.redirectUrl,
          code: callbackUrl.searchParams.get("code") ?? "",
          code_verifier: verifier,
          resource,
        }).toString(),
      });
      expect(exchanged.status).toBe(200);
      flow.provider.saveTokens(
        z
          .object({
            access_token: z.string().min(1),
            token_type: z.string(),
            refresh_token: z.string().optional(),
            scope: z.string().optional(),
          })
          .parse(await exchanged.json()),
      );
      expect(flow.identity().accessToken.length).toBeGreaterThan(0);
      const session = await request("/api/auth/get-session", {
        headers: { Cookie: flow.identity().sessionCookie },
      });
      expect(
        z
          .object({ user: z.object({ email: z.string() }) })
          .parse(await session.json()).user.email,
      ).toBe(flow.email);
    } finally {
      await postgres.cleanup({
        userEmail: ownedEmail,
        workspaceId: ownedWorkspace,
      });
      await postgres.close();
    }
  });

  it("proves native CIMD/public/confidential login, signup, explicit consent and callback navigation", async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      for (const method of ["cimd", "none", "client_secret_post"]) {
        let clientId = "https://chatgpt.com/oauth/client.json";
        let secret: string | undefined;
        const redirectUri =
          method === "cimd"
            ? "https://chatgpt.com/connector_platform_oauth_redirect"
            : callback;
        if (method !== "cimd") {
          const registered = await request("/oauth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              client_name: '<script>alert("client")</script>',
              redirect_uris: [redirectUri],
              token_endpoint_auth_method: method,
            }),
          });
          expect(registered.status).toBe(201);
          const client = (await registered.json()) as {
            client_id: string;
            client_secret?: string;
          };
          clientId = client.client_id;
          secret = client.client_secret;
        }
        for (const decision of ["deny", "approve"] as const) {
          const context = await browser.newContext({
            javaScriptEnabled: false,
          });
          try {
            const page = await context.newPage();
            let callbackUrl: URL | undefined;
            let callbackReferrer: string | undefined;
            let cspViolation = false;
            page.on("console", (message) => {
              if (message.text().includes("form-action")) cspViolation = true;
            });
            await page.route(`${redirectUri}**`, async (route) => {
              callbackUrl = new URL(route.request().url());
              callbackReferrer = route.request().headers().referer;
              await route.fulfill({
                contentType: "text/html",
                body: "<h1>Owned callback reached</h1>",
              });
            });
            const verifier = "a".repeat(43);
            const state = "synthetic-state-&=+%/雪".repeat(150);
            const query = new URLSearchParams({
              client_id: clientId,
              redirect_uri: redirectUri,
              response_type: "code",
              scope: "projects:read workspace:read offline_access",
              resource,
              state,
              code_challenge: createHash("sha256")
                .update(verifier)
                .digest("base64url"),
              code_challenge_method: "S256",
            });
            query.append("client_context", "one");
            query.append("client_context", "two");
            await page.goto(`${base}/authorize?${query}`);
            expect(new URL(page.url()).pathname).toBe("/sign-in");
            // The real script-free Auth build must honor editable primary pairs.
            for (const dark of [false, true]) {
              await expect
                .poll(async () => {
                  return page
                    .getByRole("button", { name: "Login", exact: true })
                    .evaluate((action, dark) => {
                      document.documentElement.classList.toggle("dark", dark);
                      const style = getComputedStyle(action);
                      const probe = document.createElement("span");
                      probe.style.backgroundColor = "var(--primary)";
                      probe.style.color = "var(--primary-foreground)";
                      document.body.appendChild(probe);
                      const pair = getComputedStyle(probe);
                      const matches = {
                        image: style.backgroundImage,
                        background:
                          style.backgroundColor === pair.backgroundColor,
                        foreground: style.color === pair.color,
                      };
                      probe.remove();
                      return matches;
                    }, dark);
                })
                .toEqual({ image: "none", background: true, foreground: true });
            }
            await page.evaluate(() =>
              document.documentElement.classList.remove("dark"),
            );
            // Style-only invalid-state fixture on the actual shared Input. Keep
            // a distinct opaque keyboard ring; restore before native submission.
            const emailInput = page.getByLabel("Email");
            await emailInput.focus();
            // Wait for the actual visible ring before capturing the comparison;
            // focus returns before the CSS box-shadow transition completes.
            await expect
              .poll(() =>
                emailInput.evaluate(
                  (input) => getComputedStyle(input).boxShadow,
                ),
              )
              .toMatch(/oklch\([^)]*\) 0px 0px 0px 3px/);
            const inputRing = await emailInput.evaluate(
              (input) => getComputedStyle(input).boxShadow,
            );
            try {
              await emailInput.evaluate((input) =>
                input.setAttribute("aria-invalid", "true"),
              );
              await expect
                .poll(() =>
                  emailInput.evaluate(
                    (input) => getComputedStyle(input).boxShadow,
                  ),
                )
                .toBe(inputRing);
            } finally {
              await emailInput.evaluate((input) =>
                input.setAttribute("aria-invalid", "false"),
              );
            }
            await page.emulateMedia({
              forcedColors: "active",
              reducedMotion: "reduce",
            });
            await page.keyboard.press("Tab");
            const login = page.getByRole("button", {
              name: "Login",
              exact: true,
            });
            await login.focus();
            expect(
              await login.evaluate(
                (action) => getComputedStyle(action).outlineStyle,
              ),
            ).toBe("solid");
            expect(
              await login.evaluate(
                (action) => getComputedStyle(action).outlineWidth,
              ),
            ).toBe("2px");
            await page.emulateMedia({
              forcedColors: "none",
              reducedMotion: "no-preference",
            });
            const continuation = await page
              .locator('input[name="oauth_query"]')
              .inputValue();
            expect(
              new URLSearchParams(continuation).getAll("client_context"),
            ).toEqual(["one", "two"]);
            for (const name of ["Sign up", "Sign in"]) {
              await page.getByRole("link", { name, exact: true }).click();
              expect(
                await page.locator('input[name="oauth_query"]').inputValue(),
              ).toBe(continuation);
            }
            if (method === "none") {
              await page
                .getByRole("button", { name: "Login with Google" })
                .click();
              expect(await page.getByRole("status").textContent()).toBe(
                "Google login is not available yet.",
              );
              expect(
                await page.locator('input[name="oauth_query"]').inputValue(),
              ).toBe(continuation);
            }
            await page.getByLabel("Email").fill(email);
            await page.getByLabel("Password").fill("wrong-password");
            await page
              .getByRole("button", { name: "Login", exact: true })
              .click();
            await page.getByRole("alert").waitFor();
            expect(
              await page.locator('input[name="oauth_query"]').inputValue(),
            ).toBe(continuation);
            await page.getByLabel("Email").fill(email);
            await page.getByLabel("Password").fill(password);
            if (method === "none")
              await page.getByLabel("Password").press("Enter");
            else
              await page
                .getByRole("button", { name: "Login", exact: true })
                .click();
            await page
              .getByRole("heading", { name: "Authorize access" })
              .waitFor();
            expect(
              await page.locator('input[name="oauth_query"]').count(),
            ).toBe(0);
            expect(await page.locator("script").count()).toBe(0);
            expect(await page.locator("body").textContent()).toContain(
              new URL(redirectUri).hostname,
            );
            if (method === "cimd")
              expect(await page.locator("body").textContent()).toContain(
                "Published by",
              );
            const consentCookie = (await context.cookies()).find((cookie) =>
              cookie.name.startsWith("__Host-oauth-consent-"),
            );
            expect(consentCookie).toMatchObject({
              secure: true,
              httpOnly: true,
              path: "/",
              domain: "127.0.0.1",
            });
            const decisionButton = page.getByRole("button", {
              name: decision === "approve" ? "Approve" : "Deny",
              exact: true,
            });
            if (decision === "deny") await decisionButton.press("Enter");
            else await decisionButton.click();
            await page
              .getByRole("heading", { name: "Owned callback reached" })
              .waitFor({ timeout: 5000 });
            expect(cspViolation).toBe(false);
            expect(callbackReferrer).toBe(`${base}/`);
            expect(callbackUrl?.searchParams.get("state")).toBe(state);
            expect(callbackUrl?.searchParams.get("iss")).toBe(base);
            expect(
              (await context.cookies()).some((cookie) =>
                cookie.name.startsWith("__Host-oauth-consent-"),
              ),
            ).toBe(false);
            if (decision === "deny")
              expect(callbackUrl?.searchParams.get("error")).toBe(
                "access_denied",
              );
            else {
              const code = callbackUrl?.searchParams.get("code");
              expect(code).toBeTruthy();
              const body = new URLSearchParams({
                grant_type: "authorization_code",
                client_id: clientId,
                code: code ?? "",
                redirect_uri: redirectUri,
                code_verifier: verifier,
                resource,
                ...(secret ? { client_secret: secret } : {}),
              });
              const exchanged = await request("/oauth/token", {
                method: "POST",
                body,
              });
              expect(exchanged.status).toBe(200);
              expect(await exchanged.json()).toMatchObject({
                access_token: expect.any(String),
                resource,
              });
              expect(
                (await request("/oauth/token", { method: "POST", body })).ok,
              ).toBe(false);
              // Returning users must see explicit consent again, even after a grant exists.
              await page.goto(`${base}/authorize?${query}`);
              await page
                .getByRole("heading", { name: "Authorize access" })
                .waitFor();
            }
          } finally {
            await context.close();
          }
        }
      }
      // Actual admitted signup preserves continuation; loss of navigation recovers through session inspection.
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        let signupCallback: URL | undefined;
        await page.route(`${callback}**`, async (route) => {
          signupCallback = new URL(route.request().url());
          await route.fulfill({
            contentType: "text/html",
            body: "<h1>Signup callback reached</h1>",
          });
        });
        const registered = await request("/oauth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_name: "Signup fixture",
            redirect_uris: [callback],
            token_endpoint_auth_method: "none",
          }),
        });
        const client = (await registered.json()) as { client_id: string };
        const query = new URLSearchParams({
          client_id: client.client_id,
          redirect_uri: callback,
          response_type: "code",
          scope: "projects:read",
          resource,
          code_challenge: createHash("sha256")
            .update("a".repeat(43))
            .digest("base64url"),
          code_challenge_method: "S256",
        });
        await page.goto(`${base}/authorize?${query}`);
        await page.getByRole("link", { name: "Sign up", exact: true }).click();
        await page.getByLabel("Email").fill(deniedEmail);
        await page.getByLabel("Password").fill(password);
        await page
          .getByRole("button", { name: "Create Account", exact: true })
          .click();
        await page.getByRole("alert").waitFor();
        expect(
          (await context.cookies()).some((cookie) =>
            cookie.name.includes("session_token"),
          ),
        ).toBe(false);
        await page.getByLabel("Email").fill(signupEmail);
        await page.getByLabel("Password").fill(password);
        await page
          .getByRole("button", { name: "Create Account", exact: true })
          .click();
        await page.getByRole("heading", { name: "Authorize access" }).waitFor();
        const user = await db.query.user.findFirst({
          where: eq(schema.user.email, signupEmail),
        });
        if (!user) throw new Error("Signup identity missing");
        expect(await resolveUserWorkspace(db, user.id)).toBeTruthy();
        await page.goto(`${base}/sign-in?${query}`);
        expect(await page.getByLabel("Email").count()).toBe(0);
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await page.getByRole("heading", { name: "Authorize access" }).waitFor();
        await page
          .getByRole("button", { name: "Approve", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Signup callback reached" })
          .waitFor({ timeout: 5000 });
        const signupCode = signupCallback?.searchParams.get("code");
        if (!signupCode) throw new Error("Signup callback code missing");
        expect(signupCallback?.searchParams.get("iss")).toBe(base);
        const exchanged = await request("/oauth/token", {
          method: "POST",
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: client.client_id,
            code: signupCode,
            code_verifier: "a".repeat(43),
            redirect_uri: callback,
            resource,
          }),
        });
        expect(exchanged.status).toBe(200);
        expect(await exchanged.json()).toMatchObject({
          access_token: expect.any(String),
        });
      } finally {
        await context.close();
      }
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
