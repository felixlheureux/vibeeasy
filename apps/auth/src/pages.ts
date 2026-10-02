import { agentScopes, ControlPanelSignInSchema } from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createAuth } from "./auth.js";
import type { Env } from "./env.js";

export type AuthBindings = {
  Bindings: Env;
};

export type AuthContext = Context<AuthBindings>;

export const pageHeaders = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  // Native POSTs need Origin; signed paths/queries must never enter Referer.
  "Referrer-Policy": "strict-origin",
  "X-Content-Type-Options": "nosniff",
};

// Signed OAuth envelopes include long state and repeated SDK parameters.
// Bound encoded bytes before parsing, separately from credential-only ingress.
export const MAX_OAUTH_FORM_BYTES = 64 * 1024;

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );
}

export function page(title: string, body: string, continuation?: string): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${continuation ? `<meta http-equiv="refresh" content="0;url=${escapeHtml(continuation)}">` : ""}<title>${escapeHtml(title)} · VibeEasy</title><style>body{font:16px system-ui,sans-serif;max-width:32rem;margin:5rem auto;padding:0 1.25rem;color:#18202a}form{display:grid;gap:1rem}input{font:inherit;padding:.6rem}button{font:inherit;padding:.65rem 1rem;cursor:pointer}fieldset{border:0;padding:0;display:flex;gap:.75rem}ul{line-height:1.8}.error{color:#a51b25}</style></head><body><main>${body}</main></body></html>`,
    {
      headers: { ...pageHeaders, "Content-Type": "text/html; charset=utf-8" },
    },
  );
}

function oauthQuery(request: Request): string {
  return new URL(request.url).searchParams.toString();
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return origin !== null && origin === new URL(request.url).origin;
}

function signInPage(query: string, error = false): Response {
  return page(
    "Sign in",
    `<h1>Sign in to VibeEasy</h1>${error ? '<p class="error" role="alert">Sign in failed. Check your email and password.</p>' : ""}<form method="post" action="/sign-in"><input type="hidden" name="oauth_query" value="${escapeHtml(query)}"><label>Email<br><input name="email" type="email" required autocomplete="username"></label><label>Password<br><input name="password" type="password" required autocomplete="current-password"></label><button type="submit">Sign in</button></form>`,
  );
}

export async function dispatchAuth(
  request: Request,
  path: string,
  body: object,
  env: AuthBindings["Bindings"],
): Promise<Response> {
  const db = createDb(env);
  try {
    const url = new URL(path, env.BETTER_AUTH_URL);
    return await createAuth(env, db).handler(
      new Request(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/html",
          Cookie: request.headers.get("Cookie") ?? "",
          Origin: request.headers.get("Origin") ?? "",
        },
        body: JSON.stringify(body),
      }),
    );
  } finally {
    await db.$client.end();
  }
}

async function authorizationResponse(
  response: Response,
  authOrigin: string,
  navigateFromDocument = false,
): Promise<Response> {
  const redirect = response.status >= 300 && response.status < 400;
  if (!redirect && !response.ok) return response;
  const headers = new Headers(response.headers);
  headers.set("Referrer-Policy", pageHeaders["Referrer-Policy"]);
  headers.set("Cache-Control", "no-store");
  const result = redirect
    ? undefined
    : ((await response.json()) as {
        redirect_uri?: string;
        url?: string;
      });
  const target = redirect
    ? headers.get("Location")
    : (result?.redirect_uri ?? result?.url);
  if (!target)
    return new Response("Authorization could not continue", {
      status: 502,
      headers: pageHeaders,
    });
  headers.delete("Content-Length");
  headers.set("Location", target);
  if (
    navigateFromDocument ||
    new URL(target, authOrigin).origin !== authOrigin
  ) {
    // Only an SDK-validated result can navigate outside Auth, including
    // sign-in when an existing consent grant makes another prompt unnecessary.
    // A new document avoids CSP treating the callback as a form redirect.
    const document = page(
      "Return to your assistant",
      `<h1>Return to your assistant</h1><p><a href="${escapeHtml(target)}">Continue</a></p>`,
      target,
    );
    document.headers.forEach((value, key) => headers.set(key, value));
    return new Response(document.body, { status: 200, headers });
  }
  headers.delete("Content-Type");
  return new Response(null, {
    status: redirect ? response.status : 303,
    headers,
  });
}

export function createAuthPages() {
  const routes = new Hono<AuthBindings>();
  const boundedForm = bodyLimit({ maxSize: MAX_OAUTH_FORM_BYTES });

  routes.get("/sign-in", (c) => signInPage(oauthQuery(c.req.raw)));
  routes.post("/sign-in", boundedForm, async (c) => {
    if (!sameOrigin(c.req.raw)) return c.text("Forbidden", 403);
    const form = await c.req.formData();
    const query = String(form.get("oauth_query") ?? "");
    const credentials = ControlPanelSignInSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });
    if (!credentials.success) return signInPage(query, true);
    const response = await dispatchAuth(
      c.req.raw,
      "/api/auth/sign-in/email",
      {
        ...credentials.data,
        oauth_query: query,
      },
      c.env,
    );
    if (!response.ok && response.status !== 302) return signInPage(query, true);
    return authorizationResponse(response, new URL(c.req.url).origin);
  });

  routes.get("/consent", async (c) => {
    const db = createDb(c.env);
    try {
      const auth = createAuth(c.env, db);
      const session = await auth.api.getSession({ headers: c.req.raw.headers });
      if (!session?.user)
        return c.redirect(`/sign-in?${oauthQuery(c.req.raw)}`, 303);
      const query = new URL(c.req.url).searchParams;
      const clientId = query.get("client_id");
      if (!clientId || !query.has("sig"))
        return c.text("Invalid authorization request", 400);
      const client = await auth.api.getOAuthClientPublic({
        query: { client_id: clientId },
        headers: c.req.raw.headers,
      });
      const requested = (query.get("scope") ?? "").split(" ").filter(Boolean);
      const scopes = requested.filter(
        (scope) =>
          scope === "offline_access" ||
          agentScopes.includes(scope as (typeof agentScopes)[number]),
      );
      if (scopes.length !== requested.length)
        return c.text("Invalid authorization request", 400);
      return page(
        "Authorize access",
        `<h1>Authorize access</h1><p><strong>${escapeHtml(client.client_name ?? clientId)}</strong> requests access to your VibeEasy account.</p><ul>${scopes.map((scope) => `<li>${escapeHtml(scope)}</li>`).join("")}</ul><form method="post" action="/consent"><input type="hidden" name="oauth_query" value="${escapeHtml(query.toString())}"><fieldset><button name="decision" value="approve" type="submit">Approve</button><button name="decision" value="deny" type="submit">Deny</button></fieldset></form>`,
      );
    } finally {
      await db.$client.end();
    }
  });

  routes.post("/consent", boundedForm, async (c) => {
    if (!sameOrigin(c.req.raw)) return c.text("Forbidden", 403);
    const form = await c.req.formData();
    const decision = form.get("decision");
    if (decision !== "approve" && decision !== "deny")
      return c.text("Invalid decision", 400);
    const response = await dispatchAuth(
      c.req.raw,
      "/api/auth/oauth2/consent",
      {
        accept: decision === "approve",
        oauth_query: String(form.get("oauth_query") ?? ""),
      },
      c.env,
    );
    return authorizationResponse(response, new URL(c.req.url).origin, true);
  });

  return routes;
}
