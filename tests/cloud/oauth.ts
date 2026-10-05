import { randomUUID } from "node:crypto";
import type {
  OAuthClientInformationContext,
  OAuthClientMetadata,
  OAuthClientProvider,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
} from "@modelcontextprotocol/client";
import { chromium } from "@playwright/test";
import { cloudTestConfig } from "./config.js";
import { PostgresFixture } from "./providers/postgres.js";

async function responseBody(response: Response): Promise<string> {
  if (!response.ok) {
    throw new Error(
      `PRODUCT: OAuth request failed (HTTP ${response.status}); body suppressed`,
    );
  }
  return response.text();
}

const callback = "http://127.0.0.1:39487/callback";
const scope = [
  "projects:read",
  "projects:write",
  "workspace:read",
  "workspace:write",
  "workspace:exec",
  "deployments:write",
  "offline_access",
].join(" ");

class CloudOAuthProvider implements OAuthClientProvider {
  readonly redirectUrl = callback;
  readonly clientMetadata: OAuthClientMetadata = {
    client_name: "VibeEasy cloud acceptance",
    redirect_uris: [callback],
    application_type: "native",
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    scope,
  };
  private information: StoredOAuthClientInformation;
  private storedTokens: StoredOAuthTokens | undefined;
  private verifier = "";
  private authorization: URL | undefined;
  private readonly oauthState = randomUUID();

  constructor(information: StoredOAuthClientInformation) {
    this.information = information;
  }

  state() {
    return this.oauthState;
  }
  clientInformation(_context?: OAuthClientInformationContext) {
    return this.information;
  }
  saveClientInformation(
    information: StoredOAuthClientInformation,
    _context?: OAuthClientInformationContext,
  ) {
    this.information = information;
  }
  tokens(_context?: OAuthClientInformationContext) {
    return this.storedTokens;
  }
  saveTokens(
    tokens: StoredOAuthTokens,
    _context?: OAuthClientInformationContext,
  ) {
    this.storedTokens = tokens;
  }
  redirectToAuthorization(url: URL) {
    this.authorization = url;
  }
  saveCodeVerifier(verifier: string) {
    this.verifier = verifier;
  }
  codeVerifier() {
    return this.verifier;
  }
  authorizationUrl(): URL {
    if (!this.authorization) {
      throw new Error(
        "PRODUCT: MCP OAuth client did not request authorization",
      );
    }
    return this.authorization;
  }
}

export interface CloudIdentity {
  readonly email: string;
  readonly password: string;
  readonly sessionCookie: string;
  readonly accessToken: string;
}

/** Browser/page behavior VibeEasy still owns around the SDK-managed OAuth flow. */
export class CloudOAuthFlow {
  private cookie = "";

  private constructor(
    private readonly authUrl: string,
    readonly email: string,
    readonly password: string,
    readonly provider: CloudOAuthProvider,
  ) {}

  static async create(
    authUrl: string,
    runId: string,
    postgres?: PostgresFixture,
    recordOwnedIdentity?: (email: string) => void,
  ): Promise<CloudOAuthFlow> {
    const email = `${runId}-${randomUUID()}@example.invalid`;
    // Record cleanup ownership before admission/signup/client registration can fail.
    recordOwnedIdentity?.(email);
    const password = `cloud-${randomUUID()}-${randomUUID()}`;
    const pg = postgres ?? new PostgresFixture(cloudTestConfig());
    try {
      await pg.admitEmail(email);
      const signup = await fetch(new URL("/api/auth/sign-up/email", authUrl), {
        method: "POST",
        headers: { Origin: authUrl, "Content-Type": "application/json" },
        body: JSON.stringify({ name: `VibeEasy ${runId}`, email, password }),
      });
      await responseBody(signup.clone());

      // Provider-native DCR compatibility. The MCP SDK owns discovery, PKCE,
      // state, authorization construction, token exchange and token persistence.
      const response = await fetch(new URL("/oauth/register", authUrl), {
        method: "POST",
        headers: {
          Origin: authUrl,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_name: "VibeEasy cloud acceptance",
          redirect_uris: [callback],
          application_type: "native",
          token_endpoint_auth_method: "none",
          scope,
        }),
      });
      const information = JSON.parse(
        await responseBody(response),
      ) as StoredOAuthClientInformation;
      if (!information.client_id) {
        throw new Error(
          "PRODUCT: OAuth client registration returned no client_id",
        );
      }
      return new CloudOAuthFlow(
        authUrl,
        email,
        password,
        new CloudOAuthProvider(information),
      );
    } finally {
      if (!postgres) await pg.close();
    }
  }

  async completeAuthorization(): Promise<URL> {
    const authorization = this.provider.authorizationUrl();
    if (authorization.searchParams.get("code_challenge_method") !== "S256")
      throw new Error("PRODUCT: MCP SDK did not request S256 PKCE");
    const browser = await chromium.launch();
    let phase = "sign-in";
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      let callbackUrl: URL | undefined;
      // Observe only our registered callback, without sending its code to a listener.
      await page.route(`${callback}**`, async (route) => {
        callbackUrl = new URL(route.request().url());
        await route.fulfill({
          contentType: "text/html",
          body: "Callback reached",
        });
      });
      await page.goto(authorization.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      if (new URL(page.url()).pathname !== "/sign-in")
        throw new Error("Unexpected sign-in route");
      const form = page.locator('form[action="/sign-in"][method="post"]');
      await form.locator('input[name="email"]').fill(this.email);
      await form.locator('input[name="password"]').fill(this.password);
      await form.locator('input[name="password"]').press("Enter");
      phase = "consent";
      const consent = page.locator('form[action="/consent"][method="post"]');
      await consent.waitFor();
      phase = "consent content";
      const text = await page.locator("body").textContent();
      if (
        !text?.includes("VibeEasy cloud acceptance") ||
        !text.includes("workspace:exec")
      )
        throw new Error("Consent omitted client or scopes");
      phase = "consent binding";
      const cookies = (await context.cookies()).filter(
        (cookie) => cookie.domain === new URL(this.authUrl).hostname,
      );
      if (
        !cookies.some(
          (cookie) =>
            cookie.name.startsWith("__Host-oauth-consent-") &&
            cookie.secure &&
            cookie.httpOnly,
        )
      )
        throw new Error("Missing bound consent cookie");
      phase = "human session cookie";
      this.cookie = cookies
        .filter((cookie) => cookie.name.endsWith("better-auth.session_token"))
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join("; ");
      if (!this.cookie) throw new Error("Missing human session cookie");
      phase = "callback";
      await consent.locator('button[name="decision"][value="approve"]').click();
      await page.waitForURL(
        (url) =>
          url.origin === new URL(callback).origin &&
          url.pathname === new URL(callback).pathname,
      );
      if (
        !callbackUrl?.searchParams.has("code") ||
        callbackUrl.searchParams.get("state") !== this.provider.state() ||
        callbackUrl.searchParams.get("iss") !== this.authUrl
      )
        throw new Error("Invalid callback");
      if (
        (await context.cookies()).some((cookie) =>
          cookie.name.startsWith("__Host-oauth-consent-"),
        )
      )
        throw new Error("Consent binding was not consumed");
      return callbackUrl;
    } catch {
      // Browser errors can contain authorization URLs, codes and form values.
      throw new Error(
        `PRODUCT: native OAuth ${phase} failed; browser details suppressed`,
      );
    } finally {
      await browser.close();
    }
  }

  identity(): CloudIdentity {
    const accessToken = this.provider.tokens()?.access_token;
    if (!accessToken || !this.cookie) {
      throw new Error("PRODUCT: OAuth flow has not completed");
    }
    return {
      email: this.email,
      password: this.password,
      sessionCookie: this.cookie,
      accessToken,
    };
  }
}
