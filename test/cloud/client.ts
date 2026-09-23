import { createHash, randomUUID } from "node:crypto";

const protocolVersion = "2026-07-28";

type JsonObject = Record<string, unknown>;

async function responseBody(response: Response): Promise<string> {
  const body = await response.text();
  if (!response.ok) {
    throw new Error(
      `Cloud product request failed (${response.status} ${response.statusText}): ${body.slice(0, 1_000)}`,
    );
  }
  return body;
}

function sessionCookie(response: Response): string {
  const cookie = response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
  if (!cookie) throw new Error("Better Auth response did not set a session cookie");
  return cookie;
}

function redirectLocation(response: Response, baseUrl: string): URL {
  const location = response.headers.get("location");
  if (!location) throw new Error("OAuth response did not include a redirect");
  return new URL(location, baseUrl);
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
  email: string;
  password: string;
  sessionCookie: string;
  accessToken: string;
}

export async function createCloudIdentity(
  baseUrl: string,
): Promise<CloudIdentity> {
  const suffix = randomUUID();
  const email = `cloud-${suffix}@example.invalid`;
  const password = `cloud-${randomUUID()}-${randomUUID()}`;
  const signup = await fetch(new URL("/api/auth/sign-up/email", baseUrl), {
    method: "POST",
    headers: { Origin: baseUrl, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "VibeEasy cloud acceptance", email, password }),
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
    new URL("/api/auth/oauth2/create-client", baseUrl),
    {
      method: "POST",
      headers: {
        Origin: baseUrl,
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
  if (!client.client_id) throw new Error("OAuth client registration returned no client_id");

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
    resource: new URL("/mcp", baseUrl).toString(),
  });
  const authorization = await fetch(
    new URL(`/api/auth/oauth2/authorize?${authorizeQuery}`, baseUrl),
    { redirect: "manual" },
  );
  if (authorization.status !== 302) {
    throw new Error(`OAuth authorization did not redirect (${authorization.status})`);
  }
  const signInUrl = redirectLocation(authorization, baseUrl);
  if (signInUrl.pathname !== "/sign-in") {
    throw new Error(`OAuth authorization bypassed sign-in: ${signInUrl.pathname}`);
  }
  const signInPage = await fetch(signInUrl);
  if (!(await responseBody(signInPage)).includes("Sign in to VibeEasy")) {
    throw new Error("OAuth sign-in page did not render the VibeEasy form");
  }

  const signedIn = await formPost(baseUrl, "/sign-in", {
    oauth_query: signInUrl.search.slice(1),
    email,
    password,
  });
  if (signedIn.status !== 302) {
    throw new Error(`OAuth sign-in did not redirect (${signedIn.status})`);
  }
  const session = sessionCookie(signedIn);
  const consentUrl = redirectLocation(signedIn, baseUrl);
  if (consentUrl.pathname !== "/consent") {
    throw new Error(`OAuth sign-in bypassed consent: ${consentUrl.pathname}`);
  }
  const consentPage = await fetch(consentUrl, { headers: { Cookie: session } });
  const consentHtml = await responseBody(consentPage);
  if (
    !consentHtml.includes("VibeEasy cloud acceptance") ||
    !consentHtml.includes("workspace:exec")
  ) {
    throw new Error("OAuth consent page did not show the client and requested scopes");
  }

  const approved = await formPost(
    baseUrl,
    "/consent",
    { oauth_query: consentUrl.search.slice(1), decision: "approve" },
    session,
  );
  if (approved.status !== 303) {
    throw new Error(`OAuth consent did not redirect (${approved.status})`);
  }
  const callbackUrl = redirectLocation(approved, baseUrl);
  if (callbackUrl.searchParams.get("state") !== state) {
    throw new Error("OAuth callback state did not match the client state");
  }
  const code = callbackUrl.searchParams.get("code");
  if (!code) throw new Error("OAuth callback returned no authorization code");

  const tokenResponse = await fetch(
    new URL("/api/auth/oauth2/token", baseUrl),
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code,
        code_verifier: verifier,
        redirect_uri: callback,
        resource: new URL("/mcp", baseUrl).toString(),
      }),
    },
  );
  const token = JSON.parse(await responseBody(tokenResponse)) as {
    access_token?: string;
  };
  if (!token.access_token) throw new Error("OAuth token exchange returned no access token");
  return { email, password, sessionCookie: session, accessToken: token.access_token };
}

function parseMcpResponse(body: string): JsonObject {
  if (body.trimStart().startsWith("{")) return JSON.parse(body) as JsonObject;
  const data = body
    .split("\n")
    .find((line) => line.startsWith("data:"))
    ?.slice(5)
    .trim();
  if (!data) throw new Error("MCP response was neither JSON nor an SSE data event");
  return JSON.parse(data) as JsonObject;
}

export class CloudMcpClient {
  private id = 0;

  constructor(
    private readonly baseUrl: string,
    private readonly accessToken: string,
  ) {}

  private async request(method: string, params: JsonObject = {}) {
    const response = await fetch(new URL("/mcp", this.baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": protocolVersion,
        "MCP-Method": method,
        ...(typeof params.name === "string" ? { "MCP-Name": params.name } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++this.id,
        method,
        params: {
          ...params,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": protocolVersion,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    });
    const parsed = parseMcpResponse(await responseBody(response));
    if (parsed.error) throw new Error(`MCP protocol error: ${JSON.stringify(parsed.error)}`);
    return parsed.result as JsonObject;
  }

  listTools() {
    return this.request("tools/list");
  }

  async callTool(name: string, args: JsonObject): Promise<JsonObject> {
    const result = await this.request("tools/call", { name, arguments: args });
    if (result.isError) {
      throw new Error(`MCP tool ${name} failed: ${JSON.stringify(result.content)}`);
    }
    if (!result.structuredContent || typeof result.structuredContent !== "object") {
      throw new Error(`MCP tool ${name} returned no structuredContent`);
    }
    return result.structuredContent as JsonObject;
  }
}
