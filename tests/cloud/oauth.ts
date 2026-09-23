import { createHash, randomUUID } from "node:crypto";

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
  if (location) {
    return new URL(location, baseUrl);
  }
  if (response.ok) {
    try {
      const data = (await response.clone().json()) as {
        redirect?: boolean;
        url?: string;
        redirect_uri?: string;
      };
      const target = data.url ?? data.redirect_uri;
      if (data.redirect && target) {
        return new URL(target, baseUrl);
      }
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

export interface CloudIdentity {
  readonly email: string;
  readonly sessionCookie: string;
  readonly accessToken: string;
}

export async function authorizeCloudIdentity(
  authUrl: string,
  platformUrl: string,
  runId: string,
): Promise<CloudIdentity> {
  const email = `${runId}-${randomUUID()}@example.invalid`;
  const password = `cloud-${randomUUID()}-${randomUUID()}`;
  const signup = await fetch(new URL("/api/auth/sign-up/email", authUrl), {
    method: "POST",
    headers: { Origin: authUrl, "Content-Type": "application/json" },
    body: JSON.stringify({ name: `VibeEasy ${runId}`, email, password }),
  });
  await responseBody(signup.clone());
  const ownerCookie = sessionCookie(signup);

  const callback = "http://127.0.0.1:39487/callback";
  const scopes = [
    "apps:read",
    "apps:write",
    "workspace:read",
    "workspace:write",
    "workspace:exec",
  ].join(" ");
  const clientResponse = await fetch(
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
        scope: scopes,
      }),
    },
  );
  const client = JSON.parse(await responseBody(clientResponse)) as {
    client_id?: string;
  };
  if (!client.client_id) {
    throw new Error("PRODUCT: OAuth client registration returned no client_id");
  }

  const verifier = `${randomUUID()}${randomUUID()}`.replaceAll("-", "");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomUUID();
  const authorizeQuery = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: callback,
    scope: scopes,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: new URL("/mcp", platformUrl).toString(),
  });
  const authorization = await fetch(
    new URL(`/api/auth/oauth2/authorize?${authorizeQuery}`, authUrl),
    {
      redirect: "manual",
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    },
  );
  if (
    authorization.status !== 302 &&
    authorization.status !== 303 &&
    authorization.status !== 200
  ) {
    throw new Error(
      `PRODUCT: OAuth authorization did not redirect (${authorization.status})`,
    );
  }
  const signInUrl = await resolveRedirect(authorization, authUrl);
  if (signInUrl.pathname !== "/sign-in") {
    throw new Error("PRODUCT: OAuth authorization bypassed sign-in");
  }
  const signInPage = await fetch(signInUrl);
  if (!(await responseBody(signInPage)).includes("Sign in to VibeEasy")) {
    throw new Error("PRODUCT: OAuth sign-in page did not render");
  }

  const signedIn = await formPost(authUrl, "/sign-in", {
    oauth_query: signInUrl.search.slice(1),
    email,
    password,
  });
  if (signedIn.status !== 302 && signedIn.status !== 303) {
    throw new Error(
      `PRODUCT: OAuth sign-in did not redirect (${signedIn.status})`,
    );
  }
  const session = sessionCookie(signedIn);
  const consentUrl = await resolveRedirect(signedIn, authUrl);
  if (consentUrl.pathname !== "/consent") {
    throw new Error("PRODUCT: OAuth sign-in bypassed consent");
  }
  const consentPage = await fetch(consentUrl, { headers: { Cookie: session } });
  const consentHtml = await responseBody(consentPage);
  if (
    !consentHtml.includes("VibeEasy cloud acceptance") ||
    !consentHtml.includes("workspace:exec")
  ) {
    throw new Error(
      "PRODUCT: OAuth consent omitted the client or requested scopes",
    );
  }

  const approved = await formPost(
    authUrl,
    "/consent",
    { oauth_query: consentUrl.search.slice(1), decision: "approve" },
    session,
  );
  if (approved.status !== 303 && approved.status !== 302) {
    throw new Error(
      `PRODUCT: OAuth consent did not redirect (${approved.status})`,
    );
  }
  const callbackUrl = await resolveRedirect(approved, authUrl);
  if (callbackUrl.searchParams.get("state") !== state) {
    throw new Error("PRODUCT: OAuth callback state did not match");
  }
  const code = callbackUrl.searchParams.get("code");
  if (!code) throw new Error("PRODUCT: OAuth callback returned no code");

  const tokenResponse = await fetch(
    new URL("/api/auth/oauth2/token", authUrl),
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code,
        code_verifier: verifier,
        redirect_uri: callback,
        resource: new URL("/mcp", platformUrl).toString(),
      }),
    },
  );
  const token = JSON.parse(await responseBody(tokenResponse)) as {
    access_token?: string;
  };
  if (!token.access_token) {
    throw new Error("PRODUCT: OAuth token exchange returned no access token");
  }
  return { email, sessionCookie: session, accessToken: token.access_token };
}
