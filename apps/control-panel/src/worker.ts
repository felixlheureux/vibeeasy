import {
  ControlPanelAccountSchema,
  ControlPanelChangePasswordSchema,
  ControlPanelIdentitySchema,
  ControlPanelRevokeOtherSessionsSchema,
  ControlPanelSignInSchema,
  ControlPanelSignUpSchema,
  DeploymentIdSchema,
  EnableProjectDatabaseInputSchema,
  errors,
  MAX_PROJECT_ACCOUNT_REQUEST_BYTES,
  MAX_SIGN_IN_REQUEST_BYTES,
  ProjectAccountCreateSchema,
  ProjectAccountOperationSchema,
  ProjectAccountResetSchema,
  ProjectAccountStatusSchema,
  ProjectAccountTargetSchema,
  parseProjectId,
  SessionSignOutSchema,
  WorkspacePreviewInputSchema,
} from "@vibeeasy/contracts";

const noStore = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const MAX_PRIVATE_PROFILE_RESPONSE_BYTES = 2048;

function problem(
  code:
    | "auth.required"
    | "auth.insufficient_scope"
    | "auth.unavailable"
    | "auth.outcome_unknown"
    | "request.validation_failed"
    | "workspace.not_found"
    | "project.archived",
): Response {
  const definition = errors[code];
  return Response.json(
    {
      type: `https://vibeeasy.dev/problems/${code}`,
      status: definition.status,
      code,
      title: definition.title,
      detail: definition.detail,
      retry: definition.retry,
      ...("next_action" in definition
        ? { next_action: definition.next_action }
        : {}),
    },
    {
      status: definition.status,
      headers: { ...noStore, "Content-Type": "application/problem+json" },
    },
  );
}

async function privateProfileBody(
  response: Response,
  maxBytes = MAX_PRIVATE_PROFILE_RESPONSE_BYTES,
): Promise<unknown> {
  if (!response.headers.get("content-type")?.startsWith("application/json"))
    throw new Error("Invalid private profile content type");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing private profile body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Private profile response too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

type ControlPanelRuntime = Pick<
  Env,
  "DASHBOARD_URL" | "PLATFORM_URL" | "PREVIEW_BASE_HOST"
> & {
  PLATFORM: { fetch(request: Request): Promise<Response> };
  ASSETS: { fetch(request: Request): Promise<Response> };
};

function originMatches(request: Request, dashboard: URL): boolean {
  return (
    request.headers.get("Origin") === dashboard.origin &&
    [null, "same-origin", "none"].includes(
      request.headers.get("Sec-Fetch-Site"),
    )
  );
}

async function credentialBody(
  request: Request,
  maxBytes = MAX_SIGN_IN_REQUEST_BYTES,
): Promise<unknown> {
  if (
    !request.headers.get("content-type")?.match(/^application\/json(?:\s*;|$)/i)
  )
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

function copyHostOnlyCookies(
  source: Response,
  secure: boolean,
): Headers | null {
  const headers = new Headers(noStore);
  const cookies = source.headers.getSetCookie();
  for (const cookie of cookies) {
    const [pair, ...rawAttributes] = cookie.split(";");
    if (
      !pair ||
      !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+=[\x21-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]*$/.test(
        pair,
      )
    )
      return null;
    const attributes = new Map<string, string>();
    for (const raw of rawAttributes) {
      const attribute = raw.trim();
      const separator = attribute.indexOf("=");
      const name = (
        separator < 0 ? attribute : attribute.slice(0, separator)
      ).toLowerCase();
      const value = separator < 0 ? "" : attribute.slice(separator + 1);
      if (!name || attributes.has(name)) return null;
      attributes.set(name, value);
    }
    if (
      attributes.has("domain") ||
      attributes.get("httponly") !== "" ||
      attributes.get("path") !== "/" ||
      (secure && attributes.get("secure") !== "") ||
      !["lax", "strict"].includes(
        attributes.get("samesite")?.toLowerCase() ?? "",
      )
    )
      return null;
    headers.append("Set-Cookie", cookie);
  }
  return headers;
}

function upstreamRequest(
  env: ControlPanelRuntime,
  path: string,
  init: RequestInit,
): Request {
  return new Request(new URL(path, env.PLATFORM_URL), init);
}

export async function handleControlPanel(
  request: Request,
  env: ControlPanelRuntime,
): Promise<Response> {
  const dashboard = new URL(env.DASHBOARD_URL);
  const incoming = new URL(request.url);
  if (incoming.origin !== dashboard.origin)
    return new Response("Not Found", { status: 404 });
  const operation = incoming.pathname.slice("/api/".length);
  if (
    [
      "sign-in",
      "sign-up",
      "sign-out",
      "account/change-password",
      "account/revoke-other-sessions",
    ].includes(operation) &&
    incoming.pathname.startsWith("/api/") &&
    request.method === "POST"
  ) {
    if (!originMatches(request, dashboard))
      return new Response("Forbidden", { status: 403, headers: noStore });
    const schema =
      operation === "account/change-password"
        ? ControlPanelChangePasswordSchema
        : operation === "account/revoke-other-sessions"
          ? ControlPanelRevokeOtherSessionsSchema
          : operation === "sign-out"
            ? SessionSignOutSchema
            : operation === "sign-up"
              ? ControlPanelSignUpSchema
              : ControlPanelSignInSchema;
    const parsed = schema.safeParse(
      await credentialBody(request).catch(() => null),
    );
    if (!parsed.success) return problem("request.validation_failed");
    const input = parsed.data;
    const headers = new Headers({ "Content-Type": "application/json" });
    headers.set("Origin", new URL(env.PLATFORM_URL).origin);
    headers.set("Sec-Fetch-Site", "same-origin");
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(
          env,
          `/session/${operation.replace(/^account\//, "")}`,
          {
            method: "POST",
            headers,
            body: JSON.stringify(input),
          },
        ),
      );
      await result.body?.cancel();
      if (
        operation.startsWith("account/") &&
        result.ok &&
        result.status !== 204
      )
        return problem("auth.outcome_unknown");
      if (!result.ok)
        return problem(
          operation.startsWith("account/") && result.status === 400
            ? "request.validation_failed"
            : result.status >= 500 ||
                (operation.startsWith("account/") &&
                  ![401, 403].includes(result.status))
              ? operation.startsWith("account/")
                ? "auth.outcome_unknown"
                : "auth.unavailable"
              : "auth.required",
        );
      const responseHeaders = copyHostOnlyCookies(
        result,
        dashboard.protocol === "https:",
      );
      if (
        !responseHeaders ||
        (operation !== "account/revoke-other-sessions" &&
          !responseHeaders.has("Set-Cookie"))
      )
        return problem(
          operation.startsWith("account/")
            ? "auth.outcome_unknown"
            : "auth.unavailable",
        );
      return new Response(null, { status: 204, headers: responseHeaders });
    } catch {
      return problem(
        operation.startsWith("account/")
          ? "auth.outcome_unknown"
          : "auth.unavailable",
      );
    }
  }
  const accountsMatch =
    /^\/api\/projects\/([^/]+)\/accounts\/([^/]+)(?:\/(first-user|reset-password))?$/.exec(
      incoming.pathname,
    );
  if (accountsMatch) {
    const mutation = Boolean(accountsMatch[3]);
    if (request.method !== (mutation ? "POST" : "GET"))
      return new Response("Not Found", { status: 404, headers: noStore });
    const target = ProjectAccountTargetSchema.safeParse(accountsMatch[2]);
    try {
      parseProjectId(accountsMatch[1] ?? "");
    } catch {
      return problem("request.validation_failed");
    }
    if (!target.success || incoming.search)
      return problem("request.validation_failed");
    if (
      (mutation && !originMatches(request, dashboard)) ||
      (!mutation &&
        ((request.headers.has("Origin") &&
          request.headers.get("Origin") !== dashboard.origin) ||
          ![null, "same-origin", "none"].includes(
            request.headers.get("Sec-Fetch-Site"),
          )))
    )
      return problem("auth.insufficient_scope");
    // The host-only session token is the only credential needed by Auth.
    // Cookie attributes cannot be inferred from a request; cookie issuance owns them.
    // Cloud-backed localhost can receive Auth's Secure-prefixed cookie too.
    const sessionNames =
      dashboard.protocol === "https:"
        ? ["__Secure-better-auth.session_token"]
        : ["better-auth.session_token", "__Secure-better-auth.session_token"];
    const sessions = (request.headers.get("Cookie") ?? "")
      .split(";")
      .map((part) => part.trim())
      .filter((part) =>
        sessionNames.some((name) => part.startsWith(`${name}=`)),
      );
    if (
      sessions.length !== 1 ||
      !/^[^=]+=[\x21-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/.test(sessions[0] ?? "")
    )
      return problem("auth.required");
    const headers = new Headers({
      Accept: "application/json",
      Cookie: sessions[0] ?? "",
    });
    let body: string | undefined;
    if (mutation) {
      const parsed = (
        accountsMatch[3] === "first-user"
          ? ProjectAccountCreateSchema
          : ProjectAccountResetSchema
      ).safeParse(
        await credentialBody(request, MAX_PROJECT_ACCOUNT_REQUEST_BYTES).catch(
          () => null,
        ),
      );
      if (!parsed.success) return problem("request.validation_failed");
      body = JSON.stringify(parsed.data);
      headers.set("Content-Type", "application/json");
    }
    headers.set("Origin", dashboard.origin);
    headers.set("Sec-Fetch-Site", "same-origin");
    const uncertain = mutation ? "auth.outcome_unknown" : "auth.unavailable";
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(env, `/v1/control-panel${incoming.pathname.slice(4)}`, {
          method: request.method,
          headers,
          ...(body === undefined ? {} : { body }),
          redirect: "manual",
          signal: request.signal,
        }),
      );
      if (result.status !== 200) {
        await result.body?.cancel();
        return problem(
          result.status === 400
            ? "request.validation_failed"
            : result.status === 401
              ? "auth.required"
              : result.status === 403
                ? "auth.insufficient_scope"
                : result.status === 404
                  ? "workspace.not_found"
                  : result.status === 409
                    ? "project.archived"
                    : uncertain,
        );
      }
      const json = await privateProfileBody(result);
      if (!mutation) {
        const status = ProjectAccountStatusSchema.parse(json);
        if (status.target !== target.data)
          throw new Error("Wrong account target");
        return Response.json(status, { headers: noStore });
      }
      const operation = ProjectAccountOperationSchema.parse(json);
      if (operation.status.target !== target.data)
        throw new Error("Wrong account target");
      const success = accountsMatch[3] === "first-user" ? "created" : "reset";
      if (operation.state === success)
        return new Response(null, { status: 204, headers: noStore });
      if (operation.state === "created" || operation.state === "reset")
        throw new Error("Wrong account acknowledgement");
      return Response.json(operation, { headers: noStore });
    } catch {
      return problem(uncertain);
    }
  }
  const projectMatch =
    /^\/api\/projects\/([^/]+)(\/database\/enable|\/workspace(?:\/preview-url)?|\/production|\/deployments(?:\/([^/]+))?)?$/.exec(
      incoming.pathname,
    );
  const preview = projectMatch?.[2] === "/workspace/preview-url";
  const enableDatabase = projectMatch?.[2] === "/database/enable";
  if (
    (preview || enableDatabase) &&
    request.method === "POST" &&
    !originMatches(request, dashboard)
  )
    return new Response("Forbidden", { status: 403, headers: noStore });
  if (
    (request.method === "GET" &&
      (incoming.pathname === "/api/projects" ||
        (projectMatch && !preview && !enableDatabase))) ||
    (request.method === "POST" && (preview || enableDatabase))
  ) {
    if (projectMatch) {
      try {
        if (preview)
          WorkspacePreviewInputSchema.parse({ project_id: projectMatch[1] });
        else {
          parseProjectId(projectMatch[1] ?? "");
          if (projectMatch[3]) DeploymentIdSchema.parse(projectMatch[3]);
        }
      } catch {
        return problem("request.validation_failed");
      }
    }
    if (enableDatabase) {
      const body = await credentialBody(request).catch(() => null);
      const parsed = EnableProjectDatabaseInputSchema.omit({
        project_id: true,
      }).safeParse(body);
      if (!parsed.success || incoming.search)
        return problem("request.validation_failed");
    }
    // Explicit mappings; Platform independently authorizes the session.
    const headers = new Headers({ Accept: "application/json" });
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    if (enableDatabase) headers.set("Content-Type", "application/json");
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(
          env,
          `/v1${incoming.pathname.slice(4)}${incoming.search}`,
          {
            method: preview || enableDatabase ? "POST" : "GET",
            headers,
            ...(enableDatabase ? { body: "{}" } : {}),
            signal: request.signal,
          },
        ),
      );
      const responseHeaders = new Headers(noStore);
      const contentType = result.headers.get("Content-Type");
      if (contentType) responseHeaders.set("Content-Type", contentType);
      // Stream bounded Platform results; do not forward cookies, redirects or provider headers.
      return new Response(result.body, {
        status: result.status,
        headers: responseHeaders,
      });
    } catch {
      return problem(
        enableDatabase ? "auth.outcome_unknown" : "auth.unavailable",
      );
    }
  }
  if (
    ["/api/identity", "/api/account"].includes(incoming.pathname) &&
    request.method === "GET"
  ) {
    const accountRead = incoming.pathname === "/api/account";
    const headers = new Headers();
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(
          env,
          accountRead
            ? "/v1/control-panel/account"
            : "/v1/control-panel/identity",
          { headers, signal: request.signal },
        ),
      );
      if (result.status === 200) {
        const identity = (
          accountRead ? ControlPanelAccountSchema : ControlPanelIdentitySchema
        ).safeParse(await privateProfileBody(result));
        if (!identity.success) throw new Error("Invalid identity response");
        return Response.json(identity.data, { headers: noStore });
      }
      if (result.status === 401) return problem("auth.required");
      if (result.status === 403) return problem("auth.insufficient_scope");
      return problem("auth.unavailable");
    } catch {
      return problem("auth.unavailable");
    }
  }
  if (incoming.pathname.startsWith("/api/"))
    return new Response("Not Found", { status: 404, headers: noStore });
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  headers.set(
    "Content-Security-Policy",
    `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src https://*.${env.PREVIEW_BASE_HOST}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  );
  headers.set("Referrer-Policy", "same-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(asset.body, { status: asset.status, headers });
}

export default { fetch: handleControlPanel };
