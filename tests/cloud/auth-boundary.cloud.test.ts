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
      // 1. Verify health and ready on both workers
      const authHealth = await fetch(new URL("/health", config.authUrl));
      expect(authHealth.status).toBe(200);

      const authReady = await fetch(new URL("/ready", config.authUrl));
      expect(authReady.status).toBe(200);
      const authReadyData = (await authReady.json()) as {
        status: string;
        service: string;
        contract_version: number;
      };
      expect(authReadyData.status).toBe("ready");
      expect(authReadyData.service).toBe("auth");
      expect(authReadyData.contract_version).toBe(config.contractVersion);

      const authMetadataResponse = await fetch(
        new URL("/.well-known/oauth-authorization-server", config.authUrl),
      );
      expect(authMetadataResponse.status).toBe(200);
      const authMetadata = (await authMetadataResponse.json()) as {
        issuer: string;
        authorization_endpoint: string;
        token_endpoint: string;
        registration_endpoint: string;
        client_id_metadata_document_supported: boolean;
        code_challenge_methods_supported: string[];
      };
      expect(authMetadata.issuer).toBe(config.authUrl);
      expect(authMetadata.authorization_endpoint).toBe(
        new URL("/authorize", config.authUrl).toString(),
      );
      expect(authMetadata.token_endpoint).toBe(
        new URL("/oauth/token", config.authUrl).toString(),
      );
      expect(authMetadata.registration_endpoint).toBe(
        new URL("/oauth/register", config.authUrl).toString(),
      );
      expect(authMetadata.client_id_metadata_document_supported).toBe(true);
      expect(authMetadata.code_challenge_methods_supported).toEqual(["S256"]);
      expect(authMetadata).not.toHaveProperty("jwks_uri");
      expect(JSON.stringify(authMetadata)).not.toContain("workers.dev");
      expect(
        (await fetch(new URL("/api/auth/jwks", config.authUrl))).status,
      ).toBe(404);

      const platformHealth = await fetch(
        new URL("/health", config.platformUrl),
      );
      expect(platformHealth.status).toBe(200);

      const platformReady = await fetch(new URL("/ready", config.platformUrl));
      expect(platformReady.status).toBe(200);
      const platformReadyData = (await platformReady.json()) as {
        status: string;
        service: string;
        contract_version: number;
      };
      expect(platformReadyData.status).toBe("ready");
      expect(platformReadyData.service).toBe("platform");
      expect(platformReadyData.contract_version).toBe(config.contractVersion);

      // Platform Worker must reject OAuth and Auth endpoints with 404
      const platformOAuth = await fetch(
        new URL("/api/auth/get-session", config.platformUrl),
      );
      expect(platformOAuth.status).toBe(404);

      const platformJwks = await fetch(
        new URL("/.well-known/jwks.json", config.platformUrl),
      );
      expect(platformJwks.status).toBe(404);

      // 2. Platform exposes RFC 9470/9728 OAuth protected resource metadata pointing to Auth Worker
      const metadataResponse = await fetch(
        new URL(
          "/.well-known/oauth-protected-resource/mcp",
          config.platformUrl,
        ),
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
      expect(metadata.authorization_servers).toContain(config.authUrl);
      expect(JSON.stringify(metadata)).not.toContain("workers.dev");
      expect(metadata.scopes_supported ?? []).toEqual([]);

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
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const identity = oauth.identity();
      world.userEmail = identity.email;

      // 5. Connect MCP client to Platform Worker using Auth Worker-minted access token
      const tools = await world.client.listTools();
      expect(tools.length).toBeGreaterThan(0);
      expect(tools.some((t) => t.name === "projects.create")).toBe(false);

      const listed = await world.client.callTool("projects.list", {});
      expect(Array.isArray(listed.projects)).toBe(true);

      // 6. Direct REST call to Platform Worker with session cookie validates through Auth Worker
      const workspace = await world.postgres.personalWorkspace(identity.email);
      world.workspaceId = workspace.internalId;

      const listProjectsResponse = await fetch(
        new URL(
          `/v1/projects?workspace_id=${workspace.publicId}`,
          config.platformUrl,
        ),
        {
          headers: {
            Cookie: identity.sessionCookie,
          },
        },
      );
      expect(listProjectsResponse.status).toBe(200);
      const projectsData = (await listProjectsResponse.json()) as {
        data: unknown[];
      };
      expect(Array.isArray(projectsData.data)).toBe(true);

      // 7. Verify session façade endpoints on Platform Worker
      const sessionCurrent = await fetch(
        new URL("/session/current", config.platformUrl),
        {
          headers: { Cookie: identity.sessionCookie },
        },
      );
      expect(sessionCurrent.status).toBe(200);
      const currentData = (await sessionCurrent.json()) as {
        user?: { email?: string };
      };
      expect(currentData.user?.email).toBe(identity.email);

      // 8. Real Playwright browser authentication reaches authenticated platform REST without manual cookie injection
      const browserPage = await world.browser.newPage();
      await browserPage.goto(new URL("/health", config.platformUrl).toString());

      // In-browser login via platform session façade
      const browserSignInResult = await browserPage.evaluate(
        async (creds) => {
          const res = await fetch("/session/sign-in", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(creds),
            credentials: "include",
          });
          return { ok: res.ok, status: res.status };
        },
        { email: identity.email, password: identity.password },
      );
      expect(browserSignInResult.ok).toBe(true);

      // Verify browser automatically includes session cookie on subsequent calls to /session/current
      const browserCurrentResult = await browserPage.evaluate(async () => {
        const res = await fetch("/session/current", {
          credentials: "include",
        });
        return {
          ok: res.ok,
          status: res.status,
          data: (await res.json()) as { user?: { email?: string } },
        };
      });
      expect(browserCurrentResult.ok).toBe(true);
      expect(browserCurrentResult.data.user?.email).toBe(identity.email);

      // Verify browser automatically includes session cookie on authenticated /v1/projects route
      const browserProjectsResult = await browserPage.evaluate(
        async (workspacePublicId) => {
          const res = await fetch(
            `/v1/projects?workspace_id=${workspacePublicId}`,
            {
              credentials: "include",
            },
          );
          return {
            ok: res.ok,
            status: res.status,
            data: (await res.json()) as { data: unknown[] },
          };
        },
        workspace.publicId,
      );
      expect(browserProjectsResult.ok).toBe(true);
      expect(Array.isArray(browserProjectsResult.data.data)).toBe(true);

      await browserPage.close();
    });
  });
});

it("shows the OAuth account and returns to sign-in with the same request when switching", async () => {
  await CloudAcceptanceWorld.run(config, async (world) => {
    const email = `${createRunId()}-account-switch@example.invalid`;
    const password = `oauth-${crypto.randomUUID()}-${crypto.randomUUID()}`;
    world.userEmail = email;
    await world.postgres.admitEmail(email);
    const signup = await fetch(
      new URL("/api/auth/sign-up/email", config.authUrl),
      {
        method: "POST",
        headers: { Origin: config.authUrl, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "OAuth account switch fixture",
          email,
          password,
        }),
      },
    );
    expect(signup.status).toBe(200);
    await signup.body?.cancel();
    const challenge = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("a".repeat(43)),
    );
    const q = new URLSearchParams({
      client_id: "https://chatgpt.com/oauth/client.json",
      redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect",
      response_type: "code",
      scope: "projects:read offline_access",
      resource: new URL("/mcp", config.platformUrl).href,
      state: "owned-account-switch",
      code_challenge: Buffer.from(challenge).toString("base64url"),
      code_challenge_method: "S256",
    });
    const page = await world.browser.newPage();
    await page.goto(new URL(`/authorize?${q}`, config.authUrl).href);
    const login = async () => {
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByLabel("Password", { exact: true }).press("Enter");
      await page.locator('form[action="/consent"]').waitFor();
      expect(
        await page
          .getByRole("region", { name: "Signed-in account" })
          .textContent(),
      ).toContain(email);
    };
    await login();
    const handle = await page.locator('input[name="handle"]').inputValue();
    const binding = await page
      .locator('input[name="account_binding"]')
      .inputValue();
    const originalCookies = await page.context().cookies(config.authUrl);
    const oldSession = originalCookies
      .filter((cookie) => cookie.name.endsWith("better-auth.session_token"))
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
    const oldConsent = originalCookies
      .filter((cookie) => cookie.name.startsWith("__Host-oauth-consent-"))
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
    expect(oldSession).toBeTruthy();
    await page
      .getByRole("button", { name: "Use another account", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/sign-in");
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual(
      Object.fromEntries(q),
    );
    expect(
      await page.getByRole("region", { name: "Signed-in account" }).count(),
    ).toBe(0);
    const oldIdentity = await fetch(
      new URL("/api/auth/get-session", config.authUrl),
      { headers: { Cookie: oldSession } },
    );
    expect(oldIdentity.status).toBe(200);
    expect(await oldIdentity.json()).toBeNull();
    await login();
    expect(await page.locator('input[name="handle"]').inputValue()).not.toBe(
      handle,
    );
    const freshSession = (await page.context().cookies(config.authUrl))
      .filter((cookie) => cookie.name.endsWith("better-auth.session_token"))
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
    const stale = await fetch(new URL("/consent", config.authUrl), {
      method: "POST",
      headers: {
        Origin: config.authUrl,
        Cookie: `${freshSession}; ${oldConsent}`,
      },
      body: new URLSearchParams({
        handle,
        account_binding: binding,
        decision: "approve",
      }),
      redirect: "manual",
    });
    expect(stale.status).toBe(400);
    expect(stale.headers.get("Location")).toBeNull();
    await stale.body?.cancel();
    // Leave no authorization grant: only the fresh account-switch form signs this fixture out.
    await page
      .getByRole("button", { name: "Use another account", exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === "/sign-in");
  });
});
