import {
  AuthorizationError,
  type AuthRequest,
  authorizationErrorRedirect,
  CimdFetchError,
} from "@cloudflare/workers-oauth-provider";
import {
  type agentScopes,
  ControlPanelSignInSchema,
  ControlPanelSignUpSchema,
} from "@vibeeasy/contracts";
import { isAPIError } from "better-auth/api";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createAuth } from "./auth.js";
import {
  consentAccountBinding,
  verifyConsentAccount,
} from "./consent-account.js";
import { withAuthDatabase } from "./database-scope.js";
import type { Env } from "./env.js";
import type { AuthFailureCapture } from "./failure-capture.js";
import { createOAuthAuthorizationServer } from "./oauth.js";
import {
  consentMarkup,
  credentialPage,
  page,
  pageHeaders,
} from "./presentation.js";

export {
  credentialPage,
  escapeHtml,
  page,
  pageHeaders,
} from "./presentation.js";

export type AuthBindings = {
  Bindings: Env;
  Variables: { captureAuthFailure: AuthFailureCapture };
};

export type AuthContext = Context<AuthBindings>;

// OAuth continuations include long state and repeated request parameters.
// Bound encoded bytes before parsing, separately from credential-only ingress.
export const MAX_OAUTH_FORM_BYTES = 64 * 1024;

function oauthQuery(request: Request): string {
  return new URL(request.url).search.slice(1);
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return origin !== null && origin === new URL(request.url).origin;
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

async function validatedAuthorization(env: Env, query: string) {
  if (new TextEncoder().encode(query).byteLength > MAX_OAUTH_FORM_BYTES)
    throw new AuthorizationError("invalid_request", {
      description: "Authorization request is too large",
    });
  const oauth = createOAuthAuthorizationServer(env).getOAuthApi(env);
  const request = await oauth.parseAuthRequest(
    new Request(new URL(`/authorize?${query}`, env.BETTER_AUTH_URL)),
  );
  if (request.scope.some((scope) => !Object.hasOwn(scopeDescriptions, scope))) {
    // The provider leaves the grant's scope policy to the application.
    return { oauth, request, invalidScope: true };
  }
  return { oauth, request, invalidScope: false };
}

async function requireValidAuthorization(env: Env, query: string) {
  const parsed = await validatedAuthorization(env, query);
  if (parsed.invalidScope)
    throw new AuthorizationError("invalid_scope", {
      description: "Unsupported authorization scope",
    });
  return parsed;
}

function navigation(target: string, cookies: Headers): Response {
  const document = page("Return to your assistant", "", target);
  document.headers.set("Location", target);
  for (const cookie of cookies.getSetCookie())
    document.headers.append("Set-Cookie", cookie);
  return document;
}

function returnToAuthorization(query: string, cookies?: Headers): Response {
  const headers = new Headers(pageHeaders);
  headers.set("Location", `/authorize?${query}`);
  for (const cookie of cookies?.getSetCookie() ?? [])
    headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export async function dispatchAuth(
  request: Request,
  path: string,
  body: object,
  env: AuthBindings["Bindings"],
  captureFailure?: AuthFailureCapture,
): Promise<Response> {
  return withAuthDatabase(env, captureFailure, async (db, report) => {
    const url = new URL(path, env.BETTER_AUTH_URL);
    return await createAuth(env, db, { captureFailure: report }).handler(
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

/** Rebuild only the provider-validated request; form fields never choose a callback. */
function authorizationQuery(request: AuthRequest): string {
  const query = new URLSearchParams({
    response_type: request.responseType,
    client_id: request.clientId,
    redirect_uri: request.redirectUri,
    scope: request.scope.join(" "),
    state: request.state,
  });
  if (request.codeChallenge) query.set("code_challenge", request.codeChallenge);
  if (request.codeChallengeMethod)
    query.set("code_challenge_method", request.codeChallengeMethod);
  if (request.resource) query.set("resource", request.resource);
  return query.toString();
}

async function signOutForAccountSwitch(
  request: Request,
  auth: ReturnType<typeof createAuth>,
  query: string,
  consentHeaders?: Headers,
): Promise<Response> {
  const result = await auth.api.signOut({
    headers: request.headers,
    asResponse: true,
  });
  // Pinned Better Auth may catch deletion errors. Cookie clearing alone is not revocation proof.
  if (
    !result.ok ||
    (await auth.api.getSession({
      headers: request.headers,
      query: { disableCookieCache: true },
    }))
  ) {
    return new Response(
      page(
        "Sign out unavailable",
        '<h1>Sign out could not be confirmed</h1><p role="alert">Restart sign-in from your dashboard or assistant to check your account.</p>',
      ).body,
      {
        status: 503,
        headers: { ...pageHeaders, "Content-Type": "text/html; charset=utf-8" },
      },
    );
  }
  const headers = new Headers(pageHeaders);
  headers.set("Location", `/sign-in${query ? `?${query}` : ""}`);
  for (const cookie of [
    ...result.headers.getSetCookie(),
    ...(consentHeaders?.getSetCookie() ?? []),
  ])
    headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export function createAuthPages() {
  const routes = new Hono<AuthBindings>();
  routes.use("*", async (c, next) => {
    for (const [name, value] of Object.entries(pageHeaders))
      c.header(name, value);
    await next();
  });
  const boundedForm = bodyLimit({
    maxSize: MAX_OAUTH_FORM_BYTES,
    onError: (c) => c.text("Payload Too Large", 413, pageHeaders),
  });

  routes.onError((error) => {
    const status =
      error instanceof AuthorizationError ||
      error instanceof CimdFetchError ||
      (isAPIError(error) && error.statusCode < 500)
        ? 400
        : 503;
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
      return withAuthDatabase(
        c.env,
        c.get("captureAuthFailure"),
        async (db, captureFailure) => {
          const auth = createAuth(c.env, db, {
            captureFailure,
          });
          if (query) await requireValidAuthorization(c.env, query);
          const session = await auth.api.getSession({
            headers: c.req.raw.headers,
          });
          return credentialPage({
            signup,
            query,
            authenticated: !!session,
            ...(session?.user ? { accountEmail: session.user.email } : {}),
          });
        },
      );
    });
    routes.post(path, boundedForm, async (c) => {
      if (!sameOrigin(c.req.raw)) return c.text("Forbidden", 403, pageHeaders);
      const form = await c.req.formData();
      const query = String(form.get("oauth_query") ?? "");
      return withAuthDatabase(
        c.env,
        c.get("captureAuthFailure"),
        async (db, captureFailure) => {
          const auth = createAuth(c.env, db, {
            captureFailure,
          });
          if (query) await requireValidAuthorization(c.env, query);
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
            return returnToAuthorization(query);
          } else {
            const credentials = credentialInput(form, signup);
            if (!credentials)
              return credentialPage({ signup, query, error: true });
            response = await dispatchAuth(
              c.req.raw,
              signup ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email",
              credentials,
              c.env,
              captureFailure,
            );
          }
          if (!response.ok && response.status !== 302)
            return credentialPage({ signup, query, error: true });
          if (query) return returnToAuthorization(query, response.headers);
          const document = page(
            "Signed in",
            "<h1>You’re signed in</h1><p>Return to your dashboard to continue.</p>",
          );
          for (const cookie of response.headers.getSetCookie())
            document.headers.append("Set-Cookie", cookie);
          return document;
        },
      );
    });
  }

  routes.post("/sign-out", boundedForm, async (c) => {
    if (!sameOrigin(c.req.raw)) return c.text("Forbidden", 403, pageHeaders);
    const form = await c.req.formData();
    const query = String(form.get("oauth_query") ?? "");
    if (query) await requireValidAuthorization(c.env, query);
    return withAuthDatabase(
      c.env,
      c.get("captureAuthFailure"),
      async (db, captureFailure) => {
        return await signOutForAccountSwitch(
          c.req.raw,
          createAuth(c.env, db, { captureFailure }),
          query,
        );
      },
    );
  });

  routes.get("/authorize", async (c) => {
    let parsed: Awaited<ReturnType<typeof validatedAuthorization>>;
    try {
      parsed = await validatedAuthorization(c.env, oauthQuery(c.req.raw));
    } catch (error) {
      // Only parseAuthRequest attaches a trusted redirect context.
      if (error instanceof AuthorizationError && error.redirectTo)
        return c.redirect(error.redirectTo, 302);
      throw error;
    }
    const { oauth, request, invalidScope } = parsed;
    if (invalidScope)
      return c.redirect(
        authorizationErrorRedirect(request, "invalid_scope"),
        302,
      );
    return withAuthDatabase(
      c.env,
      c.get("captureAuthFailure"),
      async (db, captureFailure) => {
        const auth = createAuth(c.env, db, {
          captureFailure,
        });
        const session = await auth.api.getSession({
          headers: c.req.raw.headers,
          query: { disableCookieCache: true },
        });
        if (!session?.user)
          return c.redirect(`/sign-in?${oauthQuery(c.req.raw)}`, 303);
        const details = await oauth.describeConsent(request);
        const consent = await oauth.beginConsent(request);
        const document = page(
          "Authorize access",
          consentMarkup(
            details,
            details.scope.map(
              (scope) =>
                scopeDescriptions[scope as keyof typeof scopeDescriptions],
            ),
            consent.handle,
            {
              email: session.user.email,
              binding: await consentAccountBinding(
                c.env.BETTER_AUTH_SECRET,
                consent.handle,
                session.user.id,
                session.session.id,
              ),
            },
          ),
        );
        // Preserve the stronger VibeEasy CSP and the provider's binding cookie/anti-frame headers.
        for (const cookie of consent.headers.getSetCookie())
          document.headers.append("Set-Cookie", cookie);
        document.headers.set("X-Frame-Options", "DENY");
        return document;
      },
    );
  });

  routes.post("/consent", boundedForm, async (c) => {
    if (!sameOrigin(c.req.raw)) return c.text("Forbidden", 403, pageHeaders);
    const form = await c.req.formData();
    const decision = form.get("decision");
    if (decision !== "approve" && decision !== "deny" && decision !== "switch")
      return c.text("Invalid decision", 400, pageHeaders);
    return withAuthDatabase(
      c.env,
      c.get("captureAuthFailure"),
      async (db, captureFailure) => {
        const auth = createAuth(c.env, db, {
          captureFailure,
        });
        const session = await auth.api.getSession({
          headers: c.req.raw.headers,
          query: { disableCookieCache: true },
        });
        if (!session?.user)
          return c.text("Sign in and restart authorization", 401, pageHeaders);
        const oauth = createOAuthAuthorizationServer(c.env).getOAuthApi(c.env);
        const handle = String(form.get("handle") ?? "");
        if (
          !(await verifyConsentAccount(
            c.env.BETTER_AUTH_SECRET,
            String(form.get("account_binding") ?? ""),
            handle,
            session.user.id,
            session.session.id,
          ))
        )
          return c.text(
            "Your account changed. Restart authorization from your assistant.",
            400,
            pageHeaders,
          );
        if (decision === "switch") {
          const cancelled = await oauth.denyConsent(c.req.raw, handle);
          return await signOutForAccountSwitch(
            c.req.raw,
            auth,
            authorizationQuery(cancelled.request),
            cancelled.headers,
          );
        }
        if (decision === "deny") {
          const denied = await oauth.denyConsent(c.req.raw, handle);
          return navigation(denied.redirectTo, denied.headers);
        }
        // No scope or request reconstruction from form values. The page approved the stored request.
        const approved = await oauth.approveConsent(c.req.raw, handle);
        if (
          approved.request.scope.some(
            (scope) => !Object.hasOwn(scopeDescriptions, scope),
          )
        )
          throw new AuthorizationError("invalid_scope", {
            description: "Unsupported authorization scope",
          });
        const { redirectTo } = await oauth.completeAuthorization({
          request: approved.request,
          userId: session.user.id,
          scope: approved.request.scope,
          metadata: {},
          props: { userId: session.user.id },
        });
        return navigation(redirectTo, approved.headers);
      },
    );
  });

  return routes;
}
