import {
  ControlPanelSignInSchema,
  DASHBOARD_HANDOFF_TTL_SECONDS,
  DashboardHandoffNonceSchema,
  DashboardHandoffRedeemSchema,
  DashboardHandoffStartSchema,
  errors,
  MAX_DASHBOARD_HANDOFF_BYTES,
} from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createAuth } from "./auth.js";
import {
  DashboardHandoffService,
  handoffNonce,
  HandoffRejected,
} from "./dashboard-handoff.js";
import {
  type AuthBindings,
  dispatchAuth,
  escapeHtml,
  page,
  pageHeaders,
  sameOrigin,
} from "./pages.js";

function authProof(request: Request): string | undefined {
  const name =
    new URL(request.url).protocol === "https:"
      ? "__Host-ve_dashboard_auth"
      : "ve_dashboard_auth";
  const values = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((pair) => pair.trim())
    .filter((pair) => pair.startsWith(`${name}=`));
  if (values.length !== 1) return undefined;
  const parsed = DashboardHandoffNonceSchema.safeParse(
    values[0]?.slice(name.length + 1),
  );
  return parsed.success ? parsed.data : undefined;
}

function withLoginCookies(request: Request, response: Response): Headers {
  const cookies = new Map(
    (request.headers.get("Cookie") ?? "")
      .split(";")
      .filter(Boolean)
      .map((pair) => {
        const index = pair.indexOf("=");
        return [pair.slice(0, index).trim(), pair.slice(index + 1)];
      }),
  );
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(";")[0] ?? "";
    const index = pair.indexOf("=");
    cookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
  return new Headers({
    Cookie: Array.from(cookies, ([key, value]) => `${key}=${value}`).join("; "),
  });
}

function signIn(intent: string, authenticated: boolean, error = false) {
  return page(
    "Continue to dashboard",
    `<h1>${authenticated ? "Continue to your dashboard" : "Sign in to VibeEasy"}</h1>${error ? '<p role="alert">Sign in failed. Check your email and password.</p>' : ""}<form method="post" action="/dashboard/sign-in"><input type="hidden" name="intent" value="${escapeHtml(intent)}">${authenticated ? "" : '<label>Email<br><input name="email" type="email" required autocomplete="username"></label><label>Password<br><input name="password" type="password" required autocomplete="current-password"></label>'}<button type="submit">${authenticated ? "Continue" : "Sign in"}</button></form>`,
  );
}

export function createDashboardAuthPages() {
  const routes = new Hono<AuthBindings>();
  routes.use(
    "/dashboard/*",
    bodyLimit({
      maxSize: MAX_DASHBOARD_HANDOFF_BYTES,
      onError: (c) => c.text("Payload Too Large", 413, pageHeaders),
    }),
  );
  routes.use(
    "/dashboard-handoff/*",
    bodyLimit({
      maxSize: MAX_DASHBOARD_HANDOFF_BYTES,
      onError: (c) => c.text("Payload Too Large", 413, pageHeaders),
    }),
  );
  routes.onError((error, c) => {
    const code =
      error instanceof HandoffRejected ? "auth.required" : "auth.unavailable";
    const definition = errors[code];
    if (new URL(c.req.url).pathname.startsWith("/dashboard/")) {
      const document = page(
        "Sign-in could not continue",
        `<h1>Sign-in could not continue</h1><p role="alert">Return to your dashboard to try again.</p><p><a href="${escapeHtml(new URL("/", c.env.DASHBOARD_URL).href)}">Return to dashboard</a></p>`,
      );
      return new Response(document.body, {
        status: definition.status,
        headers: document.headers,
      });
    }
    return c.json(
      {
        type: `https://vibeeasy.dev/problems/${code}`,
        code,
        status: definition.status,
        title: definition.title,
        detail: definition.detail,
        retry: definition.retry,
      },
      definition.status as 401 | 503,
      pageHeaders,
    );
  });
  // A single path handles browser presentation; start/redeem are narrow facade calls.
  routes.post("/dashboard-handoff/start", async (c) => {
    if (!sameOrigin(c.req.raw)) throw new HandoffRejected();
    const input = DashboardHandoffStartSchema.safeParse(await c.req.json());
    if (!input.success) throw new HandoffRejected();
    const db = createDb(c.env);
    try {
      const service = new DashboardHandoffService(
        db,
        createAuth(c.env, db),
        new URL(c.env.DASHBOARD_URL).origin,
      );
      const intent = await service.start(input.data, c.req.raw.headers);
      const url = new URL("/dashboard/sign-in", c.env.BETTER_AUTH_URL);
      url.searchParams.set("intent", intent);
      return c.json({ intent, url: url.href }, 200, pageHeaders);
    } finally {
      await db.$client.end();
    }
  });
  routes.post("/dashboard-handoff/redeem", async (c) => {
    if (!sameOrigin(c.req.raw)) throw new HandoffRejected();
    const input = DashboardHandoffRedeemSchema.safeParse(await c.req.json());
    if (!input.success) throw new HandoffRejected();
    const db = createDb(c.env);
    try {
      const service = new DashboardHandoffService(
        db,
        createAuth(c.env, db),
        new URL(c.env.DASHBOARD_URL).origin,
      );
      const result = await service.redeem(input.data, c.req.raw.headers);
      const response = c.json(
        { returnPath: result.returnPath },
        200,
        pageHeaders,
      );
      for (const cookie of result.cookies)
        response.headers.append("Set-Cookie", cookie);
      return response;
    } finally {
      await db.$client.end();
    }
  });
  routes.get("/dashboard/sign-in", async (c) => {
    const input = DashboardHandoffNonceSchema.safeParse(c.req.query("intent"));
    if (
      !input.success ||
      Array.from(new URL(c.req.url).searchParams.keys()).some(
        (key) => key !== "intent",
      )
    )
      throw new HandoffRejected();
    const proof = authProof(c.req.raw) ?? handoffNonce();
    const db = createDb(c.env);
    try {
      const auth = createAuth(c.env, db);
      await new DashboardHandoffService(
        db,
        auth,
        new URL(c.env.DASHBOARD_URL).origin,
      ).bind(input.data, proof);
      const session = await auth.api.getSession({
        headers: c.req.raw.headers,
      });
      const response = signIn(input.data, !!session);
      const secure = new URL(c.req.url).protocol === "https:";
      response.headers.append(
        "Set-Cookie",
        `${secure ? "__Host-ve_dashboard_auth" : "ve_dashboard_auth"}=${proof}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DASHBOARD_HANDOFF_TTL_SECONDS}${secure ? "; Secure" : ""}`,
      );
      return response;
    } finally {
      await db.$client.end();
    }
  });
  routes.post("/dashboard/sign-in", async (c) => {
    if (!sameOrigin(c.req.raw)) throw new HandoffRejected();
    const form = await c.req.formData();
    const input = DashboardHandoffNonceSchema.safeParse(form.get("intent"));
    const proof = authProof(c.req.raw);
    if (!input.success || !proof) throw new HandoffRejected();
    const db = createDb(c.env);
    try {
      const auth = createAuth(c.env, db);
      const service = new DashboardHandoffService(
        db,
        auth,
        new URL(c.env.DASHBOARD_URL).origin,
      );
      await service.bind(input.data, proof);
      let login: Response | undefined;
      let headers = c.req.raw.headers;
      if (form.has("email") || form.has("password")) {
        const credentials = ControlPanelSignInSchema.safeParse({
          email: form.get("email"),
          password: form.get("password"),
        });
        if (!credentials.success) return signIn(input.data, false, true);
        login = await dispatchAuth(
          c.req.raw,
          "/api/auth/sign-in/email",
          credentials.data,
          c.env,
        );
        if (!login.ok) return signIn(input.data, false, true);
        headers = withLoginCookies(c.req.raw, login);
      }
      const receipt = await service.complete(input.data, proof, headers);
      const callback = new URL("/api/auth/finish", c.env.DASHBOARD_URL);
      callback.searchParams.set("intent", input.data);
      callback.searchParams.set("receipt", receipt);
      // Fixed internal callback, no OAuth state. The receipt alone cannot grant access.
      const response = page(
        "Return to dashboard",
        `<p><a href="${escapeHtml(callback.href)}">Continue to dashboard</a></p>`,
        callback.href,
      );
      response.headers.set("Referrer-Policy", "no-referrer");
      for (const cookie of login?.headers.getSetCookie() ?? [])
        response.headers.append("Set-Cookie", cookie);
      return response;
    } finally {
      await db.$client.end();
    }
  });
  return routes;
}
