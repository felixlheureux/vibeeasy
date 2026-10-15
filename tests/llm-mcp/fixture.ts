import { createHash, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import {
  createBetaAdmission,
  createConnectedDatabase,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { startOAuthWorker } from "../../apps/auth/tests/support/oauth-worker.js";
import { MAX_RESPONSE_BYTES, MAX_TOOL_CALLS } from "./config.js";
import { boundedJson, boundedText } from "./llama-cpp.js";

export interface ObservedCall {
  name: string;
  arguments: Record<string, unknown>;
  result: Record<string, unknown>;
}

const MAX_INGRESS_BYTES = 256 * 1024;
const HTTP_TIMEOUT_MS = 15_000;
class FixtureError extends Error {}

async function listen(handler: (request: Request) => Promise<Response>) {
  let origin = "";
  const server = createServer(async (incoming, outgoing) => {
    try {
      let bytes = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) {
        bytes += chunk.length;
        if (bytes > MAX_INGRESS_BYTES) {
          outgoing.writeHead(413).end();
          return;
        }
        chunks.push(Buffer.from(chunk));
      }
      const headers = new Headers();
      for (const [key, value] of Object.entries(incoming.headers)) {
        if (value)
          headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
      const response = await handler(
        new Request(new URL(incoming.url ?? "/", origin), {
          method: incoming.method,
          headers,
          ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
        }),
      );
      outgoing.writeHead(response.status, {
        ...Object.fromEntries(response.headers),
        "set-cookie": response.headers.getSetCookie(),
      });
      const reader = response.body?.getReader();
      if (reader) {
        try {
          let outputBytes = 0;
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            outputBytes += value.byteLength;
            if (outputBytes > MAX_RESPONSE_BYTES)
              throw new Error("Fixture output budget exceeded");
            outgoing.write(value);
          }
        } finally {
          await reader.cancel();
          reader.releaseLock();
        }
      }
      outgoing.end();
    } catch {
      if (!outgoing.headersSent) outgoing.writeHead(500);
      outgoing.end("Local product fixture failed (details suppressed)");
    }
  });
  server.requestTimeout = HTTP_TIMEOUT_MS;
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return { server, origin };
  } catch (error) {
    server.close();
    throw error;
  }
}

async function stop(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

async function localFetch(url: string, init: RequestInit = {}) {
  return fetch(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
}

async function ok(response: Response, label: string) {
  if (!response.ok)
    throw new FixtureError(
      `PRODUCT fixture ${label}: HTTP ${response.status} (body suppressed)`,
    );
  return response;
}

async function redirect(response: Response, base: string, pathname: string) {
  let location = response.headers.get("location");
  if (
    !location &&
    response.ok &&
    response.headers.get("Content-Type")?.includes("application/json")
  ) {
    const data = (await boundedJson(response)) as {
      redirect?: boolean;
      url?: string;
      redirect_uri?: string;
    };
    if (data.redirect) location = data.url ?? data.redirect_uri ?? null;
  }
  if (!location)
    throw new FixtureError(
      `PRODUCT fixture missing OAuth redirect: HTTP ${response.status}`,
    );
  const url = new URL(location, base);
  if (url.origin !== base || url.pathname !== pathname)
    throw new FixtureError(
      `PRODUCT fixture unexpected OAuth redirect: HTTP ${response.status}, expected ${pathname}, same-origin=${url.origin === base}, OAuth-error=${url.searchParams.has("error")}`,
    );
  return url;
}

/** Isolated database is owned by the existing Testcontainers global setup. */
export async function createFixture(
  databaseUrl: string,
  scope = "projects:read",
) {
  const dbHandle = await createConnectedDatabase(databaseUrl);
  const db = dbHandle.db;
  const listeners: Server[] = [];
  let client: Client | undefined;
  const clients: Client[] = [];
  const email = `llm-mcp-${randomUUID()}@example.invalid`;
  const password = `synthetic-${randomUUID()}-${randomUUID()}`;
  const observations: ObservedCall[] = [];
  let observing = false;
  let receivedCalls = 0;
  let exceededBudget = false;
  let activeAllowedTools = new Set<string>();
  let worker: Awaited<ReturnType<typeof startOAuthWorker>> | undefined;
  let authBinding: Awaited<ReturnType<NonNullable<typeof worker>["getWorker"]>>;
  let platformBinding: typeof authBinding;
  async function bindingFetch(binding: typeof authBinding, request: Request) {
    const response = await binding.fetch(request.url, {
      method: request.method,
      headers: [...request.headers],
      ...(request.body ? { body: await request.arrayBuffer() } : {}),
      redirect: "manual",
    });
    const headers = new Headers();
    for (const [name, value] of response.headers) {
      if (name !== "set-cookie") headers.append(name, value);
    }
    for (const value of response.headers.getSetCookie())
      headers.append("set-cookie", value);
    const reader = response.body?.getReader();
    const body = reader
      ? new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              const { done, value } = await reader.read();
              if (done) controller.close();
              else controller.enqueue(value);
            } catch (error) {
              controller.error(error);
            }
          },
          async cancel(reason) {
            await reader.cancel(reason);
          },
        })
      : null;
    return new Response(body, { status: response.status, headers });
  }
  let closed = false;
  let phase = "localhost listeners";
  const close = async () => {
    if (closed) return;
    closed = true;
    const failures: unknown[] = [];
    const cleanup = async (action: () => Promise<unknown>) => {
      try {
        await action();
      } catch (error) {
        failures.push(error);
      }
    };
    for (const connected of clients) await cleanup(() => connected.close());
    for (const server of listeners.reverse()) await cleanup(() => stop(server));
    const ownedWorker = worker;
    if (ownedWorker) await cleanup(() => ownedWorker.dispose());
    await cleanup(async () => {
      const user = await db.query.user.findFirst({
        where: eq(schema.user.email, email),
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
        .where(eq(schema.betaAdmissions.email, email));
    });
    await cleanup(() => dbHandle.close());
    if (failures.length)
      throw new Error(
        "PRODUCT fixture owned cleanup failed (details suppressed)",
      );
  };
  try {
    const auth = await listen(async (request) =>
      bindingFetch(authBinding, request),
    );
    listeners.push(auth.server);
    const platform = await listen(async (request) => {
      const envelope =
        request.method === "POST" && new URL(request.url).pathname === "/mcp"
          ? ((await request.clone().json()) as {
              method?: string;
              params?: { name?: string; arguments?: Record<string, unknown> };
            })
          : undefined;
      const record = observing && envelope?.method === "tools/call";
      if (record) {
        receivedCalls++;
        if (
          receivedCalls > MAX_TOOL_CALLS ||
          !activeAllowedTools.has(envelope.params?.name ?? "")
        ) {
          exceededBudget = true;
          return new Response(
            "Local agent tool budget or allowed-tool boundary exceeded",
            { status: 429 },
          );
        }
      }
      const response = await bindingFetch(platformBinding, request);
      if (record) {
        // Read tools are bounded by product schemas; observe only this small owned suite.
        const body = await boundedText(response.clone());
        const data = response.headers
          .get("Content-Type")
          ?.includes("text/event-stream")
          ? body
              .split("\n")
              .find((line) => line.startsWith("data: "))
              ?.slice(6)
          : body;
        const parsed = JSON.parse(data ?? "{}") as {
          result?: Record<string, unknown>;
        };
        observations.push({
          name: envelope.params?.name ?? "",
          arguments: envelope.params?.arguments ?? {},
          result: parsed.result ?? {},
        });
      }
      return response;
    });
    listeners.push(platform.server);
    const mcpUrl = `${platform.origin}/mcp`;
    worker = await startOAuthWorker(databaseUrl, auth.origin, mcpUrl, true);
    authBinding = await worker.getWorker("auth-oauth-fixture");
    platformBinding = await worker.getWorker("platform-oauth-fixture");
    phase = "beta admission";
    await createBetaAdmission(db, { email });
    phase = "signup";
    const signup = await ok(
      await localFetch(`${auth.origin}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { Origin: auth.origin, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Synthetic local agent",
          email,
          password,
        }),
      }),
      "signup",
    );
    const cookie = signup.headers
      .getSetCookie()
      .map((value) => value.split(";", 1)[0])
      .join("; ");
    if (!cookie)
      throw new Error("PRODUCT fixture signup omitted HttpOnly session");
    const callback = `${auth.origin}/owned-test-callback`;
    phase = "OAuth registration";
    const registration = await ok(
      await localFetch(`${auth.origin}/oauth/register`, {
        method: "POST",
        headers: {
          Origin: auth.origin,
          Cookie: cookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_name: "Local LLM MCP acceptance",
          redirect_uris: [callback],
          application_type: "native",
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code"],
          response_types: ["code"],
          scope,
        }),
      }),
      "OAuth registration",
    );
    const registered = (await registration.json()) as { client_id: string };
    if (!registered.client_id)
      throw new Error("PRODUCT fixture client ID missing");
    const verifier =
      randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
    const state = randomUUID();
    const query = new URLSearchParams({
      response_type: "code",
      client_id: registered.client_id,
      redirect_uri: callback,
      scope,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      resource: mcpUrl,
    });
    phase = "OAuth authorize";
    const authorize = await localFetch(`${auth.origin}/authorize?${query}`, {
      headers: { Accept: "text/html" },
    });
    const signIn = await redirect(authorize, auth.origin, "/sign-in");
    const form = (path: string, fields: Record<string, string>, session = "") =>
      localFetch(`${auth.origin}${path}`, {
        method: "POST",
        headers: {
          Origin: auth.origin,
          Cookie: session,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(fields),
      });
    phase = "OAuth session continuation";
    const continued = await form(
      "/sign-in",
      { oauth_query: signIn.search.slice(1) },
      cookie,
    );
    const consentUrl = await redirect(continued, auth.origin, "/authorize");
    const consent = await localFetch(consentUrl.toString(), {
      headers: { Cookie: cookie },
    });
    const consentHtml = await boundedText(consent);
    const handle = /name="handle" value="([^"]+)"/.exec(consentHtml)?.[1];
    if (!handle) throw new Error("PRODUCT fixture consent handle missing");
    const accountBinding = /name="account_binding" value="([^"]+)"/.exec(
      consentHtml,
    )?.[1];
    if (!accountBinding)
      throw new Error("PRODUCT fixture account binding missing");
    const consentCookies = consent.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    phase = "OAuth consent";
    const approved = await form(
      "/consent",
      { handle, account_binding: accountBinding, decision: "approve" },
      `${cookie}; ${consentCookies}`,
    );
    const authorized = await redirect(
      approved,
      auth.origin,
      "/owned-test-callback",
    );
    if (
      authorized.searchParams.get("state") !== state ||
      authorized.searchParams.get("iss") !== auth.origin ||
      !authorized.searchParams.get("code")
    )
      throw new Error("PRODUCT fixture OAuth state/issuer/code mismatch");
    phase = "OAuth token exchange";
    const exchanged = await ok(
      await form("/oauth/token", {
        grant_type: "authorization_code",
        client_id: registered.client_id,
        code: authorized.searchParams.get("code") as string,
        code_verifier: verifier,
        redirect_uri: callback,
        resource: mcpUrl,
      }),
      "token exchange",
    );
    const token = (await exchanged.json()) as { access_token: string };
    if (!token.access_token)
      throw new Error("PRODUCT fixture access token absent");
    phase = "ownership lookup and read-fixture seeding";
    const user = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    const workspace = user && (await resolveUserWorkspace(db, user.id));
    if (!workspace)
      throw new Error(
        "PRODUCT fixture Auth lifecycle omitted ownership Workspace",
      );
    // Established read-fixture seeding: this is setup, not Project provisioning proof.
    const runId = randomUUID().slice(0, 8);
    const seeded = ["Alpha", "Beta"].map((name, index) => ({
      databaseEnabled: true,
      id: newUuidV7(),
      workspaceId: workspace.id,
      name: `Agent Fixture ${name} ${runId}`,
      slug: `fixture-${name.toLowerCase()}-${runId}`,
      lastActivityAt: new Date(Date.now() - index * 60_000),
    }));
    await db.insert(schema.projects).values(seeded);
    const projects = seeded.map((project) => ({
      id: formatProjectId(project.id),
      name: project.name,
    }));
    phase = "official MCP client preflight";
    client = new Client(
      { name: "vibeeasy-local-llm-state-verifier", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
    );
    clients.push(client);
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpUrl), {
        requestInit: {
          headers: { Authorization: `Bearer ${token.access_token}` },
        },
        onInsufficientScope: "throw",
      }),
    );
    const deterministicMcpClient = client;
    // Fail token/fixture preflight before model inference, through real HTTP + official SDK.
    const verified = await client.callTool({
      name: "projects.list",
      arguments: {},
    });
    if (verified.isError || !verified.structuredContent)
      throw new Error("PRODUCT fixture deterministic MCP preflight failed");
    const modelMcpClient = new Client(
      { name: "vibeeasy-local-llm-agent", version: "1.0.0" },
      { versionNegotiation: { mode: "auto" } },
    );
    clients.push(modelMcpClient);
    await modelMcpClient.connect(
      new StreamableHTTPClientTransport(new URL(mcpUrl), {
        requestInit: {
          headers: { Authorization: `Bearer ${token.access_token}` },
        },
        onInsufficientScope: "throw",
      }),
    );
    const discovered = await modelMcpClient.listTools();
    return {
      mcpUrl,
      accessToken: token.access_token,
      projects,
      deterministicMcpClient,
      modelMcpClient,
      discoveredTools: discovered.tools,
      instructions: modelMcpClient.getInstructions(),
      observations,
      beginObservation(allowed: string[]) {
        observations.length = 0;
        receivedCalls = 0;
        exceededBudget = false;
        activeAllowedTools = new Set(allowed);
        observing = true;
      },
      endObservation() {
        observing = false;
        if (exceededBudget)
          throw new Error("Model exceeded allowed tools or bounded call count");
      },
      async projectState() {
        return db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.workspaceId, workspace.id));
      },
      close,
    };
  } catch (error) {
    await close();
    throw new Error(
      `PRODUCT fixture setup failed during ${phase}: ${error instanceof FixtureError ? error.message : "details suppressed"}.`,
    );
  }
}
