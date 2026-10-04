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
  const body = await response.text();
  if (!response.ok) {
    throw new Error(
      `PRODUCT: request failed (${response.status} ${response.statusText}): ${body.slice(0, 1_000)}`,
    );
  }
  return body;
}

function sessionCookie(response: Response): string {
  const cookie = response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
  if (!cookie) throw new Error("PRODUCT: auth response set no session cookie");
  return cookie;
}

async function resolveRedirect(
  response: Response,
  baseUrl: string,
): Promise<URL> {
  const location = response.headers.get("location");
  if (location) return new URL(location, baseUrl);
  if (response.ok) {
    try {
      const data = (await response.clone().json()) as {
        redirect?: boolean;
        url?: string;
        redirect_uri?: string;
      };
      const target = data.url ?? data.redirect_uri;
      if (data.redirect && target) return new URL(target, baseUrl);
    } catch {}
  }
  throw new Error("PRODUCT: OAuth response included no redirect");
}

async function formPost(
  baseUrl: string,
  path: string,
  fields: Record<string, string>,
  cookie = "",
) {
  return fetch(new URL(path, baseUrl), {
    method: "POST",
    redirect: "manual",
    headers: {
      Origin: baseUrl,
      Cookie: cookie,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  });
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
    await pg.admitEmail(email);
    const signup = await fetch(new URL("/api/auth/sign-up/email", authUrl), {
      method: "POST",
      headers: { Origin: authUrl, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `VibeEasy ${runId}`, email, password }),
    });
    await responseBody(signup.clone());
    const ownerCookie = sessionCookie(signup);

    // Better Auth has DCR disabled and CIMD is fail-closed today, so the fixture
    // pre-registers its native client. The SDK owns discovery, PKCE, state,
    // authorization construction, token exchange, and token persistence.
    const response = await fetch(
      new URL("/api/auth/oauth2/create-client", authUrl),
      {
        method: "POST",
        headers: {
          Origin: authUrl,
          Cookie: ownerCookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_name: "VibeEasy cloud acceptance",
          redirect_uris: [callback],
          application_type: "native",
          token_endpoint_auth_method: "none",
          scope,
        }),
      },
    );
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
  }

  async completeAuthorization(): Promise<URL> {
    const authorization = await fetch(this.provider.authorizationUrl(), {
      redirect: "manual",
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    const signInUrl = await resolveRedirect(authorization, this.authUrl);
    if (signInUrl.pathname !== "/sign-in") {
      throw new Error(
        `PRODUCT: OAuth authorization bypassed sign-in: ${signInUrl.toString()}`,
      );
    }
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const response = await page.goto(signInUrl.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      if (response?.status() !== 200)
        throw new Error("PRODUCT: OAuth sign-in page did not render");
      // Prove the current shared credential form, rather than historical copy.
      const form = page.locator('form[action="/sign-in"][method="post"]');
      await form.locator('input[name="email"][type="email"]').waitFor();
      await form.locator('input[name="password"][type="password"]').waitFor();
      await form
        .locator('button[type="submit"]:not([name="provider"])')
        .waitFor();
    } finally {
      await browser.close();
    }

    const signedIn = await formPost(this.authUrl, "/sign-in", {
      oauth_query: signInUrl.search.slice(1),
      email: this.email,
      password: this.password,
    });
    this.cookie = sessionCookie(signedIn);
    const consentUrl = await resolveRedirect(signedIn, this.authUrl);
    if (consentUrl.pathname !== "/consent") {
      throw new Error("PRODUCT: OAuth sign-in bypassed consent");
    }
    const consentPage = await fetch(consentUrl, {
      headers: { Cookie: this.cookie },
    });
    const consentHtml = await responseBody(consentPage);
    if (
      !consentHtml.includes("VibeEasy cloud acceptance") ||
      !consentHtml.includes("workspace:exec")
    ) {
      throw new Error("PRODUCT: OAuth consent omitted client or scopes");
    }
    const approved = await formPost(
      this.authUrl,
      "/consent",
      { oauth_query: consentUrl.search.slice(1), decision: "approve" },
      this.cookie,
    );
    return resolveRedirect(approved, this.authUrl);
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
