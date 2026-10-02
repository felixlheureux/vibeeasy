import {
  agentScopes,
  ControlPanelSignInSchema,
  ControlPanelSignUpSchema,
} from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { loadingDocument } from "@vibeeasy/ui/loading-document";
import { isAPIError } from "better-auth/api";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createAuth } from "./auth.js";
import type { Env } from "./env.js";
import {
  authFrame,
  type CredentialPresentation,
  consentMarkup,
  credentialMarkup,
} from "./presentation.js";

export type AuthBindings = {
  Bindings: Env;
};

export type AuthContext = Context<AuthBindings>;

export const pageHeaders = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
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

export function page(
  title: string,
  body: string,
  continuation?: string,
  framed = false,
): Response {
  return new Response(
    continuation
      ? loadingDocument(continuation)
      : `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${continuation ? `<meta http-equiv="refresh" content="0;url=${escapeHtml(continuation)}">` : ""}<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"><title>${escapeHtml(title)} · VibeEasy</title><link rel="stylesheet" href="/assets/ui.css"></head><body>${framed ? body : authFrame(body)}</body></html>`,
    {
      headers: { ...pageHeaders, "Content-Type": "text/html; charset=utf-8" },
    },
  );
}

function oauthQuery(request: Request): string {
  return new URL(request.url).search.slice(1);
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return origin !== null && origin === new URL(request.url).origin;
}

export function credentialPage(options: CredentialPresentation): Response {
  return page(
    options.signup ? "Create your account" : "Sign in",
    credentialMarkup(options),
    undefined,
    true,
  );
}

/** Better Auth requires a name; it is a fixed display default, never identity. */
export function credentialInput(form: FormData, signup: boolean) {
  const parsed = (
    signup ? ControlPanelSignUpSchema : ControlPanelSignInSchema
  ).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  return parsed.success
    ? { ...parsed.data, ...(signup ? { name: "VibeEasy user" } : {}) }
    : undefined;
}

export async function validatedOAuthClient(
  auth: ReturnType<typeof createAuth>,
  query: string,
) {
  const clientId = new URLSearchParams(query).get("client_id");
  if (!clientId) throw new Error("Invalid authorization request");
  // The SDK validates its signature/expiry before any client context is displayed.
  return auth.api.getOAuthClientPublicPrelogin({
    body: { client_id: clientId, oauth_query: query },
  });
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
  if (!redirect && !response.ok) {
    const document = page(
      "Authorization could not continue",
      '<h1>Authorization could not continue</h1><p role="alert">Restart the connection from your assistant.</p>',
    );
    return new Response(document.body, {
      status: response.status >= 500 ? 503 : 400,
      headers: document.headers,
    });
  }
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
    document.headers.forEach((value, key) => {
      headers.set(key, value);
    });
    return new Response(document.body, { status: 200, headers });
  }
  headers.delete("Content-Type");
  return new Response(null, {
    status: redirect ? response.status : 303,
    headers,
  });
}

const scopeDescriptions = {
  "projects:read": "View your Projects (projects:read)",
  "projects:write": "Create and manage your Projects (projects:write)",
  "workspace:read":
    "Read Project source and development state (workspace:read)",
  "workspace:write": "Edit and checkpoint Project source (workspace:write)",
  "workspace:exec": "Run commands in your Project workspace (workspace:exec)",
  "deployments:write": "Deploy your Projects (deployments:write)",
  offline_access: "Keep access when you are away (offline_access)",
} satisfies Record<(typeof agentScopes)[number] | "offline_access", string>;

export function createAuthPages() {
  const routes = new Hono<AuthBindings>();
  const boundedForm = bodyLimit({
    maxSize: MAX_OAUTH_FORM_BYTES,
    onError: (c) => c.text("Payload Too Large", 413, pageHeaders),
  });

  routes.onError((error) => {
    const status = isAPIError(error) && error.statusCode < 500 ? 400 : 503;
    const document = page(
      "Authentication unavailable",
      '<h1>Authentication could not continue</h1><p role="alert">Restart sign-in from your dashboard or assistant.</p>',
    );
    return new Response(document.body, { status, headers: document.headers });
  });
  for (const signup of [false, true]) {
    const path = signup ? "/sign-up" : "/sign-in";
    routes.get(path, async (c) => {
      const query = oauthQuery(c.req.raw);
      if (!query && !c.req.header("Cookie")) return credentialPage({ signup });
      const db = createDb(c.env);
      try {
        const auth = createAuth(c.env, db);
        if (query) await validatedOAuthClient(auth, query);
        const session = await auth.api.getSession({
          headers: c.req.raw.headers,
        });
        const parameters = new URLSearchParams(query);
        const requiresLogin =
          (parameters.get("prompt") ?? "").split(" ").includes("login") ||
          parameters.has("max_age");
        return credentialPage({
          signup,
          query,
          authenticated: !!session && !requiresLogin,
        });
      } finally {
        await db.$client.end();
      }
    });
    routes.post(path, boundedForm, async (c) => {
      if (!sameOrigin(c.req.raw)) return c.text("Forbidden", 403, pageHeaders);
      const form = await c.req.formData();
      const query = String(form.get("oauth_query") ?? "");
      const db = createDb(c.env);
      try {
        const auth = createAuth(c.env, db);
        if (query) await validatedOAuthClient(auth, query);
        const provider = form.get("provider");
        if (!signup && (provider === "Apple" || provider === "Google"))
          return credentialPage({ query, provider });
        const session = await auth.api.getSession({
          headers: c.req.raw.headers,
        });
        let response: Response;
        if (session && !form.has("email") && !form.has("password")) {
          if (!query)
            return page(
              "Signed in",
              "<h1>You’re signed in</h1><p>Return to your dashboard to continue.</p>",
            );
          response = await dispatchAuth(
            c.req.raw,
            "/api/auth/oauth2/continue",
            { selected: true, oauth_query: query },
            c.env,
          );
        } else {
          const credentials = credentialInput(form, signup);
          if (!credentials)
            return credentialPage({ signup, query, error: true });
          response = await dispatchAuth(
            c.req.raw,
            signup ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email",
            { ...credentials, ...(query ? { oauth_query: query } : {}) },
            c.env,
          );
        }
        if (!response.ok && response.status !== 302)
          return credentialPage({ signup, query, error: true });
        if (query)
          return authorizationResponse(response, new URL(c.req.url).origin);
        const document = page(
          "Signed in",
          "<h1>You’re signed in</h1><p>Return to your dashboard to continue.</p>",
        );
        for (const cookie of response.headers.getSetCookie())
          document.headers.append("Set-Cookie", cookie);
        return document;
      } finally {
        await db.$client.end();
      }
    });
  }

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
      const client = await validatedOAuthClient(auth, oauthQuery(c.req.raw));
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
        consentMarkup(
          client.client_name ?? "Your assistant",
          scopes.map(
            (scope) =>
              scopeDescriptions[scope as keyof typeof scopeDescriptions],
          ),
          oauthQuery(c.req.raw),
        ),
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
