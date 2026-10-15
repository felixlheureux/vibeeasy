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
  type ErrorCode,
  errors,
  MAX_PROJECT_CREATION_REQUEST_BYTES,
  MAX_SIGN_IN_REQUEST_BYTES,
  ProblemDetailsSchema,
  parseProjectId,
  SessionSignOutSchema,
} from "@vibeeasy/contracts";
import { dashboardAssetContentSecurityPolicy } from "./asset-policy.js";
import {
  type BffDiagnostics,
  createBffDiagnostics,
  responseCorrelation,
} from "./worker-diagnostics.js";

const noStore = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const MAX_PRIVATE_PROFILE_RESPONSE_BYTES = 2048;

function problem(
  code: ErrorCode,
  references?: { request_id: string; operation_id: string; error_id?: string },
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
      ...references,
      ...("next_action" in definition
        ? { next_action: definition.next_action }
        : {}),
    },
    {
      status: definition.status,
      headers: {
        ...noStore,
        "Content-Type": "application/problem+json",
        ...(references
          ? {
              "Request-Id": references.request_id,
              "Operation-Id": references.operation_id,
            }
          : {}),
      },
    },
  );
}

async function privateProfileBody(
  response: Response,
  maxBytes = MAX_PRIVATE_PROFILE_RESPONSE_BYTES,
): Promise<unknown> {
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0,
    failed = false,
    failure: unknown;
  const secondary = (cause: unknown, role: string) => {
    if (cause === failure) return;
    const cleanup = new Error(`Upstream response ${role} failed`, { cause });
    failure = failed
      ? new AggregateError(
          [failure, cleanup],
          "Upstream body and cleanup failed",
          { cause: failure },
        )
      : cleanup;
    failed = true;
  };
  try {
    if (
      !/^application\/(?:json|problem\+json)(?:\s*;|$)/i.test(
        response.headers.get("content-type") ?? "",
      )
    )
      throw new Error("Invalid upstream JSON content type");
    if (!reader) throw new Error("Missing upstream JSON body");
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes)
        throw new Error("Upstream JSON response exceeds its byte limit");
      chunks.push(value);
    }
  } catch (cause) {
    failed = true;
    failure = cause;
  }
  if (reader) {
    try {
      await reader.cancel();
    } catch (cause) {
      secondary(cause, "cancel");
    }
    try {
      reader.releaseLock();
    } catch (cause) {
      secondary(cause, "release");
    }
  }
  if (failed) throw failure;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  try {
    return JSON.parse(decoded);
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
    const safe = new SyntaxError("Upstream response contains invalid JSON");
    safe.stack =
      "SyntaxError: Upstream response contains invalid JSON\n" +
      (cause.stack ?? "")
        .split("\n")
        .filter((line) => /^\s+at /.test(line))
        .join("\n");
    throw safe;
  }
}

const MAX_UPSTREAM_PROBLEM_BYTES = 32_768;
function forwardedHeaders(response: Response): Headers {
  const headers = new Headers(noStore);
  const contentType = response.headers.get("Content-Type");
  if (contentType) headers.set("Content-Type", contentType);
  for (const [field, value] of Object.entries(responseCorrelation(response)))
    headers.set(field === "request_id" ? "Request-Id" : "Operation-Id", value);
  return headers;
}
async function upstreamProblem(response: Response): Promise<Response | null> {
  if (
    !/^application\/problem\+json(?:\s*;|$)/i.test(
      response.headers.get("content-type") ?? "",
    )
  )
    return null;
  const parsed = ProblemDetailsSchema.safeParse(
    await privateProfileBody(response, MAX_UPSTREAM_PROBLEM_BYTES),
  );
  if (!parsed.success || parsed.data.status !== response.status)
    throw new Error(
      "Upstream problem details failed canonical response validation",
    );
  return Response.json(parsed.data, {
    status: response.status,
    headers: forwardedHeaders(response),
  });
}

type ControlPanelRuntime = Pick<Env, "DASHBOARD_URL" | "PLATFORM_URL"> & {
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

function copyHostOnlyCookies(source: Response, secure: boolean): Headers {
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
      throw new Error("Session response contains a malformed cookie pair");
    const attributes = new Map<string, string>();
    for (const raw of rawAttributes) {
      const attribute = raw.trim();
      const separator = attribute.indexOf("=");
      const name = (
        separator < 0 ? attribute : attribute.slice(0, separator)
      ).toLowerCase();
      const value = separator < 0 ? "" : attribute.slice(separator + 1);
      if (!name || attributes.has(name))
        throw new Error(
          "Session response contains a malformed or duplicate cookie attribute",
        );
      attributes.set(name, value);
    }
    if (attributes.has("domain"))
      throw new Error("Session response cookie must be host-only");
    if (attributes.get("httponly") !== "")
      throw new Error("Session response cookie requires HttpOnly");
    if (attributes.get("path") !== "/")
      throw new Error("Session response cookie requires root Path");
    if (secure && attributes.get("secure") !== "")
      throw new Error("Session response cookie requires Secure on HTTPS");
    if (
      !["lax", "strict"].includes(
        attributes.get("samesite")?.toLowerCase() ?? "",
      )
    )
      throw new Error(
        "Session response cookie requires an allowed SameSite value",
      );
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
  const diagnostics = createBffDiagnostics(request);
  try {
    return await routeControlPanel(request, env, diagnostics);
  } catch (cause) {
    return problem(
      "internal.unexpected",
      diagnostics.capture(cause, "bff.route", "internal.unexpected"),
    );
  }
}

async function routeControlPanel(
  request: Request,
  env: ControlPanelRuntime,
  diagnostics: BffDiagnostics,
): Promise<Response> {
  const fetchPlatform = (upstream: Request) => {
    upstream.headers.set("Operation-Id", diagnostics.references.operation_id);
    return env.PLATFORM.fetch(upstream);
  };
  const localFailure = (
    code: ErrorCode,
    cause: unknown,
    phase: string,
    response?: Response,
  ) => {
    const failure =
      response && !response.ok && !phase.endsWith(".status")
        ? new AggregateError(
            [
              Object.assign(
                new Error("Upstream HTTP response could not be processed"),
                { status: response.status },
              ),
              cause,
            ],
            "Upstream status and response processing failed",
            { cause },
          )
        : cause;
    return problem(code, diagnostics.capture(failure, phase, code, response));
  };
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
    let archiveResponse: Response | undefined;
    let archivePhase = "archive.transport";
    try {
      const result = await fetchPlatform(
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
      archiveResponse = result;
      if (result.status !== 200) {
        archivePhase = "archive.problem";
        const canonical = await upstreamProblem(result);
        if (canonical) {
          canonical.headers.set("Cache-Control", "private, no-store");
          return canonical;
        }
        archivePhase = "archive.cleanup";
        await result.body?.cancel();
        if (result.status >= 500 || result.status < 400) {
          const response = localFailure(
            "source.unavailable",
            Object.assign(
              new Error("Archive upstream returned an unavailable status"),
              { status: result.status },
            ),
            "archive.status",
            result,
          );
          response.headers.set("Cache-Control", "private, no-store");
          return response;
        }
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
      for (const [field, value] of Object.entries(responseCorrelation(result)))
        headers.set(
          field === "request_id" ? "Request-Id" : "Operation-Id",
          value,
        );
      return new Response(result.body, { headers });
    } catch (cause) {
      if (request.signal.aborted) return archiveProblem("source.unavailable");
      const response = localFailure(
        "source.unavailable",
        cause,
        archivePhase,
        archiveResponse,
      );
      response.headers.set("Cache-Control", "private, no-store");
      return response;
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
    diagnostics.protect(Object.values(input));
    const headers = new Headers({ "Content-Type": "application/json" });
    headers.set("Origin", new URL(env.PLATFORM_URL).origin);
    headers.set("Sec-Fetch-Site", "same-origin");
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    let sessionResponse: Response | undefined;
    let sessionPhase = "session.transport";
    try {
      const result = await fetchPlatform(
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
      sessionResponse = result;
      if (!result.ok) {
        sessionPhase = "session.problem";
        const canonical = await upstreamProblem(result);
        if (canonical) return canonical;
      }
      sessionPhase = "session.cleanup";
      await result.body?.cancel();
      if (
        operation.startsWith("account/") &&
        result.ok &&
        result.status !== 204
      )
        return localFailure(
          "auth.outcome_unknown",
          new Error("Unexpected account security success status"),
          "session.security_status",
          result,
        );
      if (!result.ok && result.status >= 500)
        return localFailure(
          operation.startsWith("account/")
            ? "auth.outcome_unknown"
            : "auth.unavailable",
          Object.assign(
            new Error("Session upstream returned an unavailable status"),
            { status: result.status },
          ),
          "session.status",
          result,
        );
      if (
        !result.ok &&
        operation.startsWith("account/") &&
        ![400, 401, 403].includes(result.status)
      )
        return localFailure(
          "auth.outcome_unknown",
          Object.assign(
            new Error("Unexpected account security response status"),
            { status: result.status },
          ),
          "session.status",
          result,
        );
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
      sessionPhase = "session.cookies";
      const responseHeaders = copyHostOnlyCookies(
        result,
        dashboard.protocol === "https:",
      );
      if (
        operation !== "account/revoke-other-sessions" &&
        !responseHeaders.has("Set-Cookie")
      )
        throw new Error(
          "Session mutation response omitted its required cookie",
        );
      return new Response(null, { status: 204, headers: responseHeaders });
    } catch (cause) {
      return localFailure(
        operation.startsWith("account/")
          ? "auth.outcome_unknown"
          : "auth.unavailable",
        cause,
        sessionPhase,
        sessionResponse,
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
    diagnostics.protect(Object.values(parsed.data));
    const headers = new Headers({
      Accept: "application/json",
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: new URL(env.PLATFORM_URL).origin,
      "Sec-Fetch-Site": "same-origin",
    });
    let creationResponse: Response | undefined;
    let creationPhase = "projects.create.transport";
    try {
      const result = await fetchPlatform(
        upstreamRequest(env, "/v1/control-panel/projects", {
          method: "POST",
          headers,
          body: JSON.stringify(parsed.data),
          signal: request.signal,
        }),
      );
      creationResponse = result;
      if (!result.ok) {
        creationPhase = "projects.create.problem";
        const canonical = await upstreamProblem(result);
        if (canonical) return canonical;
      }
      creationPhase = "projects.create.response";
      const responseHeaders = forwardedHeaders(result);
      return new Response(result.body, {
        status: result.status,
        headers: responseHeaders,
      });
    } catch (cause) {
      // Admission may have committed; shared inspect-first semantics require inspection.
      return localFailure(
        "internal.unexpected",
        cause,
        creationPhase,
        creationResponse,
      );
    }
  }
  const projectMatch =
    /^\/api\/projects\/([^/]+)(\/database\/enable|\/workspace|\/production|\/deployments(?:\/([^/]+))?)?$/.exec(
      incoming.pathname,
    );
  const creationCatalog = incoming.pathname === "/api/project-creation";
  if (creationCatalog && request.method === "GET") {
    if (incoming.search) return problem("request.validation_failed");
    if (!request.headers.get("Cookie")) return problem("auth.required");
  }
  const enableDatabase = projectMatch?.[2] === "/database/enable";
  if (
    enableDatabase &&
    request.method === "POST" &&
    !originMatches(request, dashboard)
  )
    return new Response("Forbidden", { status: 403, headers: noStore });
  if (
    (request.method === "GET" &&
      (incoming.pathname === "/api/projects" ||
        creationCatalog ||
        (projectMatch && !enableDatabase))) ||
    (request.method === "POST" && enableDatabase)
  ) {
    if (projectMatch) {
      try {
        parseProjectId(projectMatch[1] ?? "");
        if (projectMatch[3]) DeploymentIdSchema.parse(projectMatch[3]);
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
    let productResponse: Response | undefined;
    const productFamily = enableDatabase
      ? "projects.database_enable"
      : "projects.read";
    let productPhase = `${productFamily}.transport`;
    try {
      const result = await fetchPlatform(
        upstreamRequest(
          env,
          creationCatalog
            ? "/v1/control-panel/project-creation"
            : `/v1${incoming.pathname.slice(4)}${incoming.search}`,
          {
            method: enableDatabase ? "POST" : "GET",
            headers,
            ...(enableDatabase ? { body: "{}" } : {}),
            signal: request.signal,
          },
        ),
      );
      productResponse = result;
      if (!result.ok) {
        productPhase = `${productFamily}.problem`;
        const canonical = await upstreamProblem(result);
        if (canonical) return canonical;
      }
      productPhase = `${productFamily}.response`;
      const responseHeaders = forwardedHeaders(result);
      // Stream bounded Platform results; do not forward cookies, redirects or provider headers.
      return new Response(result.body, {
        status: result.status,
        headers: responseHeaders,
      });
    } catch (cause) {
      if (request.signal.aborted && !enableDatabase)
        return problem("internal.unexpected");
      return localFailure(
        "internal.unexpected",
        cause,
        productPhase,
        productResponse,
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
    let profileResponse: Response | undefined;
    let profilePhase = "profile.transport";
    try {
      const result = await fetchPlatform(
        upstreamRequest(
          env,
          accountRead
            ? "/v1/control-panel/account"
            : "/v1/control-panel/identity",
          { headers, signal: request.signal },
        ),
      );
      profileResponse = result;
      if (!result.ok) {
        profilePhase = "profile.problem";
        const canonical = await upstreamProblem(result);
        if (canonical) return canonical;
      }
      if (result.status === 200) {
        profilePhase = "profile.decode";
        const decoded = await privateProfileBody(result);
        profilePhase = "profile.schema";
        const identity = (
          accountRead ? ControlPanelAccountSchema : ControlPanelIdentitySchema
        ).safeParse(decoded);
        if (!identity.success) {
          const issue = identity.error.issues[0];
          const field = issue?.path.find((part) =>
            ["authenticated", "accountScope", "email"].includes(String(part)),
          );
          throw new Error(
            `Invalid private profile contract${field ? ` at ${String(field)}` : ""}${issue ? ` (${issue.code})` : ""}`,
          );
        }
        return Response.json(identity.data, { headers: noStore });
      }
      await result.body?.cancel();
      if (result.status === 401) return problem("auth.required");
      if (result.status === 403) return problem("auth.insufficient_scope");
      return localFailure(
        "auth.unavailable",
        Object.assign(
          new Error("Private profile upstream returned an unavailable status"),
          { status: result.status },
        ),
        "profile.status",
        result,
      );
    } catch (cause) {
      if (request.signal.aborted) return problem("auth.unavailable");
      return localFailure(
        "auth.unavailable",
        cause,
        profilePhase,
        profileResponse,
      );
    }
  }
  if (incoming.pathname.startsWith("/api/"))
    return new Response("Not Found", { status: 404, headers: noStore });
  let assetPhase = "assets.fetch";
  try {
    const asset = await env.ASSETS.fetch(request);
    assetPhase = "assets.response";
    const headers = new Headers(asset.headers);
    headers.set(
      "Content-Security-Policy",
      dashboardAssetContentSecurityPolicy(),
    );
    headers.set("Referrer-Policy", "same-origin");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(asset.body, { status: asset.status, headers });
  } catch (cause) {
    if (request.signal.aborted) return problem("internal.unexpected");
    return localFailure("internal.unexpected", cause, assetPhase);
  }
}

export default { fetch: handleControlPanel };
