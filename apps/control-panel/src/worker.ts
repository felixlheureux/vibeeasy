import {
  ControlPanelAccountSchema,
  ControlPanelChangePasswordSchema,
  ControlPanelCreateProjectInputSchema,
  ControlPanelIdentitySchema,
  ControlPanelRevokeOtherSessionsSchema,
  ControlPanelSignInSchema,
  ControlPanelSignUpSchema,
  DeploymentIdSchema,
  EnableProjectDatabaseInputSchema,
  errors,
  MAX_FILE_BYTES,
  MAX_PROJECT_CREATION_REQUEST_BYTES,
  MAX_SIGN_IN_REQUEST_BYTES,
  parseProjectId,
  SessionSignOutSchema,
  WorkspacePreviewInputSchema,
  WorkspacePreviewStartInputSchema,
} from "@vibeeasy/contracts";

import { dashboardAssetContentSecurityPolicy } from "./asset-policy.js";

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
    | "workspace.outcome_unknown"
    | "workspace.not_found"
    | "project.archived"
    | "source.checkpoint_not_available"
    | "source.archive_too_large"
    | "source.unavailable",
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
  const archiveMatch = /^\/api\/projects\/([^/]+)\/source-archive$/.exec(
    incoming.pathname,
  );
  if (archiveMatch && request.method === "GET") {
    const archiveProblem = (code: Parameters<typeof problem>[0]) => {
      const response = problem(code);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    };
    if (request.headers.has("Authorization") || !request.headers.get("Cookie"))
      return archiveProblem("auth.required");
    const origin = request.headers.get("Origin");
    const site = request.headers.get("Sec-Fetch-Site");
    if (
      (origin !== null && origin !== dashboard.origin) ||
      (origin === null
        ? site !== "same-origin"
        : ![null, "same-origin", "none"].includes(site))
    )
      return archiveProblem("auth.insufficient_scope");
    try {
      parseProjectId(archiveMatch[1] ?? "");
    } catch {
      return archiveProblem("request.validation_failed");
    }
    if (incoming.search) return archiveProblem("request.validation_failed");
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(
          env,
          `/v1/control-panel/projects/${archiveMatch[1]}/source-archive`,
          {
            headers: {
              Cookie: request.headers.get("Cookie") ?? "",
              Accept: "application/octet-stream",
            },
            signal: request.signal,
          },
        ),
      );
      if (result.status !== 200) {
        await result.body?.cancel();
        return archiveProblem(
          result.status === 401
            ? "auth.required"
            : result.status === 403 || result.status === 404
              ? "auth.insufficient_scope"
              : result.status === 409
                ? "source.checkpoint_not_available"
                : result.status === 413
                  ? "source.archive_too_large"
                  : "source.unavailable",
        );
      }
      const headers = new Headers({
        ...noStore,
        "Cache-Control": "private, no-store",
      });
      for (const name of [
        "Content-Type",
        "Content-Length",
        "X-VibeEasy-Source-Size",
        "X-VibeEasy-Source-SHA256",
        "X-VibeEasy-Source-Commit",
      ]) {
        const value = result.headers.get(name);
        if (value) headers.set(name, value);
      }
      return new Response(result.body, { headers });
    } catch {
      return archiveProblem("source.unavailable");
    }
  }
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
  if (incoming.pathname === "/api/projects" && request.method === "POST") {
    if (!originMatches(request, dashboard))
      return new Response("Forbidden", { status: 403, headers: noStore });
    const cookie = request.headers.get("Cookie");
    if (!cookie) return problem("auth.required");
    const parsed = ControlPanelCreateProjectInputSchema.safeParse(
      await credentialBody(request, MAX_PROJECT_CREATION_REQUEST_BYTES).catch(
        () => null,
      ),
    );
    if (!parsed.success || incoming.search)
      return problem("request.validation_failed");
    const headers = new Headers({
      Accept: "application/json",
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: new URL(env.PLATFORM_URL).origin,
      "Sec-Fetch-Site": "same-origin",
    });
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(env, "/v1/control-panel/projects", {
          method: "POST",
          headers,
          body: JSON.stringify(parsed.data),
          signal: request.signal,
        }),
      );
      const responseHeaders = new Headers(noStore);
      const contentType = result.headers.get("Content-Type");
      if (contentType) responseHeaders.set("Content-Type", contentType);
      return new Response(result.body, {
        status: result.status,
        headers: responseHeaders,
      });
    } catch {
      // The admission may have committed. Inspect Project list/name before retrying.
      return problem("auth.outcome_unknown");
    }
  }
  const projectMatch =
    /^\/api\/projects\/([^/]+)(\/database\/enable|\/workspace(?:\/preview-(?:url|start))?|\/production|\/deployments(?:\/([^/]+))?)?$/.exec(
      incoming.pathname,
    );
  const creationCatalog = incoming.pathname === "/api/project-creation";
  if (creationCatalog && request.method === "GET") {
    if (incoming.search) return problem("request.validation_failed");
    if (!request.headers.get("Cookie")) return problem("auth.required");
  }
  const previewStart = projectMatch?.[2] === "/workspace/preview-start";
  const preview =
    previewStart || projectMatch?.[2] === "/workspace/preview-url";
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
        creationCatalog ||
        (projectMatch && !preview && !enableDatabase))) ||
    (request.method === "POST" && (preview || enableDatabase))
  ) {
    if (projectMatch) {
      try {
        if (preview)
          (previewStart
            ? WorkspacePreviewStartInputSchema
            : WorkspacePreviewInputSchema
          ).parse({ project_id: projectMatch[1] });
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
    if (preview && !cookie) return problem("auth.required");
    if (previewStart) {
      // Startup grants no command, port, wake or recovery override.
      const body: unknown =
        request.body === null
          ? {}
          : await credentialBody(request, MAX_FILE_BYTES).catch(() => null);
      const parsed = WorkspacePreviewStartInputSchema.safeParse(
        typeof body === "object" && body !== null && !Array.isArray(body)
          ? { project_id: projectMatch?.[1], ...body }
          : null,
      );
      if (
        !parsed.success ||
        parsed.data.project_id !== projectMatch?.[1] ||
        incoming.search
      )
        return problem("request.validation_failed");
    }

    if (cookie) headers.set("Cookie", cookie);
    if (preview) {
      headers.set("Origin", new URL(env.PLATFORM_URL).origin);
      headers.set("Sec-Fetch-Site", "same-origin");
    }
    if (enableDatabase) headers.set("Content-Type", "application/json");
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(
          env,
          creationCatalog
            ? "/v1/control-panel/project-creation"
            : `/v1${incoming.pathname.slice(4)}${incoming.search}`,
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
        previewStart
          ? "workspace.outcome_unknown"
          : enableDatabase
            ? "auth.outcome_unknown"
            : "auth.unavailable",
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
    dashboardAssetContentSecurityPolicy(env.PREVIEW_BASE_HOST),
  );
  headers.set("Referrer-Policy", "same-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(asset.body, { status: asset.status, headers });
}

export default { fetch: handleControlPanel };
