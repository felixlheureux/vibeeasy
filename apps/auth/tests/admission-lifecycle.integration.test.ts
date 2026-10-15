import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import * as dbModule from "@vibeeasy/db";
import {
  checkUserAdmission,
  createBetaAdmission,
  createConnectedDatabase,
  type ConnectedDatabase,
  type ConnectedDatabaseHandle,
  ensureUserWorkspace,
  resolveUserWorkspace,
  revokeBetaAdmission,
  schema,
  verifyBetaAdmission,
} from "@vibeeasy/db";
import { newUuidV7 } from "@vibeeasy/contracts";
import { eq, inArray } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { createAuthFailureCapture } from "../src/failure-capture.js";
import { createAdmissionLifecycleHooks } from "../src/lifecycle.js";
import { createAuth } from "../src/auth.js";
import app, { createAuthApp } from "../src/index.js";

const base = "http://localhost:8788";
const resource = "http://localhost:8787/mcp";
const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: base,
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: resource,
} as never;
let db: ConnectedDatabase;
let dbHandle: ConnectedDatabaseHandle;

const cleanupEmails: string[] = [];
const cleanupAdmissionIds: string[] = [];

async function request(path: string, init: RequestInit = {}) {
  return app.request(`${base}${path}`, init, env);
}

function sessionCookie(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("Auth Worker Beta Admission Lifecycle (integration)", () => {
  let artifactDirectory: string;
  let compiledCreateAuth: typeof createAuth;
  beforeAll(async () => {
    dbHandle = await createConnectedDatabase(inject("databaseUrl"));
    db = dbHandle.db;
    // Match the private SDK's deployed filename allowlist without admitting
    // local filesystem paths or fabricating Error.stack coordinates.
    artifactDirectory = await mkdtemp(join(import.meta.dirname, "../node_modules/.session-origin-"));
    const artifact = join(artifactDirectory, "entrypoint.js");
    await build({
      entryPoints: [join(import.meta.dirname, "../src/auth.ts")],
      outfile: artifact,
      bundle: true,
      external: ["node:*", "better-auth", "better-auth/*", "@better-auth/*", "drizzle-orm", "drizzle-orm/*", "@sentry/*"],
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
      format: "esm",
      platform: "node",
      target: "es2022",
    });
    compiledCreateAuth = (await import(pathToFileURL(artifact).href)).createAuth;
  });
  afterAll(async () => {
    if (artifactDirectory) await rm(artifactDirectory, { recursive: true, force: true });
  });
  afterAll(async () => {
    if (cleanupAdmissionIds.length > 0) {
      await db
        .delete(schema.betaAdmissions)
        .where(inArray(schema.betaAdmissions.id, cleanupAdmissionIds));
    }
    if (cleanupEmails.length > 0) {
      const users = await db
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(inArray(schema.user.email, cleanupEmails));

      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        const members = await db
          .select({ workspaceId: schema.workspaceMembers.workspaceId })
          .from(schema.workspaceMembers)
          .where(inArray(schema.workspaceMembers.userId, userIds));

        const workspaceIds = members.map((m) => m.workspaceId);
        if (workspaceIds.length > 0) {
          await db
            .delete(schema.workspaces)
            .where(inArray(schema.workspaces.id, workspaceIds));
        }
        await db.delete(schema.user).where(inArray(schema.user.id, userIds));
      }
    }
    await dbHandle.close();
  });

  it("redeems a token-only invite once and recovers the admitted session", async () => {
    const { admission, rawToken } = await createBetaAdmission(db, { generateToken: true });
    cleanupAdmissionIds.push(admission.id);
    const signup = async (email: string) => {
      cleanupEmails.push(email);
      return request("/api/auth/sign-up/email", {
        method: "POST", headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({ name: "Invited friend", email, password: "ValidPassword123!", invite_token: rawToken }),
      });
    };
    const email = `invited-${newUuidV7()}@example.invalid`;
    const response = await signup(email);
    expect(response.status).toBe(200);
    const body = await response.json() as { user: { id: string } };
    expect(JSON.stringify(body)).not.toContain(rawToken);
    expect((await checkUserAdmission(db, body.user.id)).id).toBe(admission.id);
    expect(await resolveUserWorkspace(db, body.user.id)).toBeTruthy();
    const session = await request("/api/auth/get-session", { headers: { Cookie: sessionCookie(response) } });
    expect(await session.json()).toMatchObject({ user: { email } });
    const reused = await signup(`reused-${newUuidV7()}@example.invalid`);
    expect(reused.status).toBe(403);
    expect(await reused.text()).not.toContain(rawToken);
  });

  it("admits at most one concurrent token redemption", async () => {
    const { admission, rawToken } = await createBetaAdmission(db, { generateToken: true });
    cleanupAdmissionIds.push(admission.id);
    const emails = [0, 1].map(() => `race-${newUuidV7()}@example.invalid`);
    cleanupEmails.push(...emails);
    const responses = await Promise.all(emails.map(email => request("/api/auth/sign-up/email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Concurrent friend", email, password: "ValidPassword123!", invite_token: rawToken }),
    })));
    expect(responses.map(r => r.status).sort()).toEqual([200, 403]);
    const winner = await responses.find(r => r.status === 200)!.json() as { user: { id: string } };
    expect((await checkUserAdmission(db, winner.user.id)).id).toBe(admission.id);
    expect(await resolveUserWorkspace(db, winner.user.id)).toBeTruthy();
    const loser = responses.find(r => r.status !== 200)!;
    expect(loser.headers.get("set-cookie")).toBeNull();
    expect(await loser.text()).not.toContain(rawToken);
  });

  it.each(["invalid", "expired", "revoked", "wrong-email"])("denies %s invitations safely", async (kind) => {
    const email = `denied-${newUuidV7()}@example.invalid`;
    cleanupEmails.push(email);
    const { admission, rawToken } = await createBetaAdmission(db, {
      generateToken: true,
      email: kind === "wrong-email" ? `bound-${newUuidV7()}@example.invalid` : undefined,
      expiresAt: kind === "expired" ? new Date(0) : undefined,
    });
    cleanupAdmissionIds.push(admission.id);
    if (kind === "revoked") await revokeBetaAdmission(db, admission.id);
    const token = kind === "invalid" ? "vbe_beta_invalid" : rawToken;
    const response = await request("/api/auth/sign-up/email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Denied friend", email, password: "ValidPassword123!", invite_token: token }),
    });
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain(token);
    expect(await db.select().from(schema.user).where(eq(schema.user.email, email))).toHaveLength(0);
  });

  it("1. admitted account and session establishment succeeds and converges personal workspace", async () => {
    const email = `admitted-${newUuidV7()}@example.invalid`;
    const password = "ValidPassword123!";
    cleanupEmails.push(email);

    const { admission } = await createBetaAdmission(db, { email });
    cleanupAdmissionIds.push(admission.id);

    // Sign up through real Better Auth HTTP handler
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Alice Admitted", email, password }),
    });

    expect(signup.status).toBe(200);
    const cookie = sessionCookie(signup);
    expect(cookie).toContain("session_token");

    const session = await request("/api/auth/get-session", { headers: { Cookie: cookie } });
    expect(session.status).toBe(200);
    expect(await session.json()).toMatchObject({ user: { email } });
    const logout = await request("/api/auth/sign-out", {
      method: "POST", headers: { Origin: base, Cookie: cookie },
    });
    expect(logout.status).toBe(200);
    expect(await (await request("/api/auth/get-session", { headers: { Cookie: cookie } })).json()).toBeNull();
    const signin = await request("/api/auth/sign-in/email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ email, password }),
    });
    expect(signin.status).toBe(200);
    expect(await (await request("/api/auth/get-session", { headers: { Cookie: sessionCookie(signin) } })).json()).toMatchObject({ user: { email } });

    // Verify user row exists
    const [user] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1);
    expect(user).toBeDefined();

    // Verify admission was claimed by this user
    const [claimedAdmission] = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.id, admission.id));
    expect(claimedAdmission?.claimedByUserId).toBe(user!.id);
    expect(claimedAdmission?.consumedAt).not.toBeNull();

    // Verify personal workspace exists and user is owner
    const workspace = await resolveUserWorkspace(db, user!.id);
    expect(workspace).not.toBeNull();
    expect(workspace?.slug).toBe(`workspace-${user!.id}`);

    const [member] = await db
      .select()
      .from(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, user!.id));
    expect(member?.workspaceId).toBe(workspace!.id);
    expect(member?.role).toBe("owner");
  });

  it("retired Better Auth OAuth and JWT endpoints have no handler", async () => {
    for (const path of ["/api/auth/oauth2/register", "/api/auth/oauth2/token", "/api/auth/oauth2/authorize", "/api/auth/jwks", "/api/auth/token", "/api/auth/.well-known/openid-configuration"]) {
      const response = await request(path, { method: path.endsWith("register") || path.endsWith("oauth2/token") ? "POST" : "GET" });
      expect(response.status, path).toBe(404);
    }
  });

  it("2. unadmitted establishment fails before usable session/account path completes", async () => {
    const email = `uninvited-${newUuidV7()}@example.invalid`;
    const password = "ValidPassword123!";
    cleanupEmails.push(email);

    // HTTP sign up attempt for uninvited user
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Uninvited User", email, password }),
    });

    expect(signup.status).toBe(403);
    const body = (await signup.json()) as { code: string };
    expect(body.code).toBe("admission.not_found");

    // No user created
    const users = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, email));
    expect(users).toHaveLength(0);

    // Direct server API also rejects unadmitted user
    const auth = createAuth(env, db);
    await expect(
      auth.api.signUpEmail({
        body: { name: "Uninvited Direct", email, password },
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      body: { code: "admission.not_found" },
    });
  });

  it("3. safe public denial avoids admission/email enumeration", async () => {
    const password = "ValidPassword123!";

    // A. Expired admission
    const expiredEmail = `expired-${newUuidV7()}@example.invalid`;
    cleanupEmails.push(expiredEmail);
    const { admission: expiredAdmission } = await createBetaAdmission(db, {
      email: expiredEmail,
      expiresAt: new Date(Date.now() - 60_000), // 1 minute ago
    });
    cleanupAdmissionIds.push(expiredAdmission.id);

    const expiredRes = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({
        name: "Expired User",
        email: expiredEmail,
        password,
      }),
    });
    expect(expiredRes.status).toBe(403);
    const expiredBody = (await expiredRes.json()) as { code: string };
    expect(expiredBody.code).toBe("admission.not_found");

    // B. Revoked before signup
    const revokedEmail = `revoked-pre-${newUuidV7()}@example.invalid`;
    cleanupEmails.push(revokedEmail);
    const { admission: revokedAdmission } = await createBetaAdmission(db, {
      email: revokedEmail,
    });
    cleanupAdmissionIds.push(revokedAdmission.id);
    await revokeBetaAdmission(db, revokedAdmission.id);

    const revokedRes = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({
        name: "Revoked Pre User",
        email: revokedEmail,
        password,
      }),
    });
    expect(revokedRes.status).toBe(403);
    const revokedBody = (await revokedRes.json()) as { code: string };
    expect(revokedBody.code).toBe("admission.not_found");

    // Both expired and revoked return identical status and error code as completely uninvited
  });

  it("4. returning user whose admission was revoked cannot establish a new session", async () => {
    const email = `revoke-returning-${newUuidV7()}@example.invalid`;
    const password = "ValidPassword123!";
    cleanupEmails.push(email);

    const { admission } = await createBetaAdmission(db, { email });
    cleanupAdmissionIds.push(admission.id);

    // Initial signup succeeds
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Bob Returning", email, password }),
    });
    expect(signup.status).toBe(200);

    // Confirm returning sign-in works initially
    const firstSignIn = await request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ email, password }),
    });
    expect(firstSignIn.status).toBe(200);

    // Maintainer revokes admission
    await revokeBetaAdmission(db, admission.id);

    // Next sign-in attempt is denied with admission.revoked
    const revokedSignIn = await request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ email, password }),
    });
    expect(revokedSignIn.status).toBe(403);
    const body = (await revokedSignIn.json()) as { code: string; message: string };
    expect(body.code).toBe("admission.revoked");

    // Direct server API also blocks revoked user session creation
    const auth = createAuth(env, db);
    await expect(
      auth.api.signInEmail({
        body: { email, password },
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      body: { code: "admission.revoked" },
    });
  });

  it("5. repeated and concurrent setup converges exactly one personal workspace", async () => {
    const email = `concurrent-${newUuidV7()}@example.invalid`;
    const password = "ValidPassword123!";
    cleanupEmails.push(email);

    const { admission } = await createBetaAdmission(db, { email });
    cleanupAdmissionIds.push(admission.id);

    // Sign up
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "Carol Concurrent", email, password }),
    });
    expect(signup.status).toBe(200);

    const [user] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1);
    expect(user).toBeDefined();

    // Trigger concurrent sign-in / session creation
    const responses = await Promise.all([
      request("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({ email, password }),
      }),
      request("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({ email, password }),
      }),
      request("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({ email, password }),
      }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    // Must have exactly ONE personal workspace in PostgreSQL
    const members = await db
      .select()
      .from(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, user!.id));
    expect(members).toHaveLength(1);

    const [workspace] = await db
      .select()
      .from(schema.workspaces)
      .where(eq(schema.workspaces.id, members[0]!.workspaceId));
    expect(workspace?.slug).toBe(`workspace-${user!.id}`);
  });

  it("6. injected personal workspace failure during signup recovers on subsequent sign-in", async () => {
    const email = `recover-${newUuidV7()}@example.invalid`;
    const password = "ValidPassword123!";
    cleanupEmails.push(email);

    const { admission } = await createBetaAdmission(db, { email });
    cleanupAdmissionIds.push(admission.id);

    // Create an auth instance where ensureWorkspace intentionally fails during signup
    let shouldFailWorkspace = true;
    const failingEnsureWorkspace: typeof ensureUserWorkspace = async (
      d,
      u,
      opts,
    ) => {
      if (shouldFailWorkspace) {
        throw new Error("Simulated transient workspace creation failure");
      }
      return ensureUserWorkspace(d, u, opts);
    };

    const failingAuth = createAuth(env, db, {
      ensureWorkspace: failingEnsureWorkspace,
    });

    // Sign up via server API with failing workspace hook
    await expect(
      failingAuth.api.signUpEmail({
        body: { name: "Dave Recovery", email, password },
      }),
    ).rejects.toThrow("Simulated transient workspace creation failure");

    // The user record in PostgreSQL was committed
    const [user] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1);
    expect(user).toBeDefined();

    // Verify workspace was NOT created yet
    const workspaceBefore = await resolveUserWorkspace(db, user!.id);
    expect(workspaceBefore).toBeNull();

    // Now recovery: next time user signs in, ensureWorkspace succeeds
    shouldFailWorkspace = false;
    const recoveringAuth = createAuth(env, db, {
      ensureWorkspace: failingEnsureWorkspace,
    });

    const signInRes = await recoveringAuth.api.signInEmail({
      body: { email, password },
    });
    expect(signInRes.user.id).toBe(user!.id);
    expect(signInRes.token).toBeDefined();

    // Personal workspace is now converged and exists!
    const workspaceAfter = await resolveUserWorkspace(db, user!.id);
    expect(workspaceAfter).not.toBeNull();
    expect(workspaceAfter?.slug).toBe(`workspace-${user!.id}`);

    const [member] = await db
      .select()
      .from(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, user!.id));
    expect(member?.role).toBe("owner");
  });


  async function authEvidence(
    action: (
      captureFailure: ReturnType<typeof createAuthFailureCapture>,
      events: string[],
      settle: () => Promise<void>,
      waitUntil: (work: Promise<unknown>) => void,
    ) => Promise<void>,
    failSinks = false,
  ) {
    const events: string[] = [],
      pending: Promise<unknown>[] = [];
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, init) => {
        events.push(String(init?.body ?? ""));
        if (failSinks) throw new Error("owned SDK transport rejected");
        return new Response("", { status: 200 });
      });
    const log = vi.spyOn(console, "error").mockImplementation(() => {
      if (failSinks) throw new Error("owned console sink rejected");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const capture = createAuthFailureCapture(
      {
        SENTRY_AUTH_DSN:
          "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
        VIBEEASY_ENVIRONMENT: "test",
        VIBEEASY_RELEASE: "460-fixture",
      },
      {
        waitUntil: (work) => {
          pending.push(work);
        },
      },
    );
    try {
      await action(capture, events, async () => {
        await Promise.all(pending);
      }, (work) => { pending.push(work); });
      if (failSinks) expect(warn).toHaveBeenCalledWith(expect.objectContaining({ event: "telemetry.delivery_failed" }));
      expect(log).toHaveBeenCalledTimes(events.length);
    } finally {
      await Promise.all(pending);
      fetch.mockRestore();
      log.mockRestore();
      warn.mockRestore();
    }
  }

  it("captures the actual admission DB rejection before classification and framework-consumed DB failure before Response conversion", async () => {
    await authEvidence(async (captureFailure, events, settle) => {
      const brokenHandle = await createConnectedDatabase(inject("databaseUrl"));
      const broken = brokenHandle.db;
      await broken.$client.query("SELECT 1");
      await brokenHandle.close();
      const queries = vi.spyOn(broken.$client, "query");
      const hooks = createAdmissionLifecycleHooks(broken, { captureFailure });
      await expect(
        hooks.user.validateUserInfo({
          user: { id: newUuidV7(), email: "private@example.invalid" },
          source: { action: "sign-in" },
        }),
      ).rejects.toThrow();
      await settle();
      expect(events).toHaveLength(1);
      expect(events[0]).toContain("admission.validation");
      expect(events[0]).toContain("Client was closed and is not queryable");
      expect(events[0]).not.toMatch(/SELECT|select |private@example|params:/);
      expect(queries).toHaveBeenCalledOnce();
      await expect(
        hooks.databaseHooks.session.create.before({ userId: newUuidV7() }),
      ).rejects.toThrow("query");
      await settle();
      expect(events).toHaveLength(2);
      expect(events[1]).toContain("admission.session_before");
      expect(queries).toHaveBeenCalledTimes(2); // No missing-admission recovery query.
      const auth = createAuth(env, broken, { captureFailure });
      const response = await auth.handler(
        new Request(`${base}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: base },
          body: JSON.stringify({
            email: "private@example.invalid",
            password: "private-password",
          }),
        }),
      );
      expect(response.status).toBe(500);
      await settle();
      expect(events).toHaveLength(3);
      expect(events[2]).toContain("auth.api");
      expect(events[2]).toContain("Client was closed and is not queryable");
      expect(events[2]).not.toMatch(
        /private-password|private@example|SELECT|params:/,
      );
    });
  });

  it.each(["direct", "http", "sink-failure"] as const)(
    "retains the real session database origin once through %s lookup",
    async (entry) => {
      const email = `session-origin-${newUuidV7()}@example.invalid`;
      cleanupEmails.push(email);
      const { admission } = await createBetaAdmission(db, { email });
      cleanupAdmissionIds.push(admission.id);
      const signup = await createAuth(env, db).api.signUpEmail({
        body: { name: "Session origin", email, password: "PrivatePassword123!" },
        asResponse: true,
      });
      expect(signup.status).toBe(200);
      const cookie = sessionCookie(signup);
      expect(cookie).toContain("session_token");
      await authEvidence(async (captureFailure, events, settle) => {
        const brokenHandle = await createConnectedDatabase(inject("databaseUrl"));
        const broken = brokenHandle.db;
        await broken.$client.query("SELECT 1");
        await brokenHandle.close();
        const auth = compiledCreateAuth(env, broken, { captureFailure });
        if (entry !== "http") {
          await expect(auth.api.getSession({
            headers: new Headers({ Cookie: cookie }),
            query: { disableCookieCache: true },
          })).rejects.toThrow("Failed to get session");
        } else {
          const response = await auth.handler(new Request(
            `${base}/api/auth/get-session?disableCookieCache=true`,
            { headers: { Cookie: cookie } },
          ));
          expect(response.status).toBe(500);
          expect(await response.text()).not.toContain("Client was closed");
        }
        await settle();
        expect(events).toHaveLength(1);
        expect(events[0]).toContain("auth.session_read");
        expect(events[0]).toContain("Client was closed and is not queryable");
        const event = JSON.parse(events[0]!.split("\n")[2]!);
        expect(event.exception.values.some((value: { stacktrace?: { frames?: { filename: string; lineno: number; colno: number }[] } }) =>
          value.stacktrace?.frames?.some((frame) => frame.filename === "entrypoint.js" && frame.lineno > 0 && frame.colno > 0),
        )).toBe(true);
        expect(events[0]).not.toMatch(/SELECT|select |params:|PrivatePassword123/);
        expect(events[0]).not.toContain(email);
        expect(events[0]).not.toContain(cookie);
      }, entry === "sink-failure");
    },
  );

  it.each(["/sign-in", "/sign-up", "/api/auth/get-session"])(
    "page/request scope retains session origin and cleanup once at %s",
    async (path) => {
      const email = `page-origin-${newUuidV7()}@example.invalid`;
      cleanupEmails.push(email);
      const { admission } = await createBetaAdmission(db, { email });
      cleanupAdmissionIds.push(admission.id);
      const signup = await createAuth(env, db).api.signUpEmail({
        body: { name: "Page origin", email, password: "PrivatePassword123!" },
        asResponse: true,
      });
      expect(signup.status).toBe(200);
      const cookie = sessionCookie(signup);
      const originalConnect = Client.prototype.connect;
      const originalEnd = Client.prototype.end;
      const connect = vi.spyOn(Client.prototype, "connect").mockImplementation(async function (this: Client) {
        await (originalConnect as () => Promise<Client>).call(this);
        await (originalEnd as () => Promise<void>).call(this);
        return this;
      } as never);
      const close = vi.spyOn(Client.prototype, "end").mockRejectedValue(new Error("distinct session cleanup failure password=private-session-cleanup"));
      try {
        await authEvidence(async (_capture, events, settle, waitUntil) => {
          const response = await createAuthApp().request(`${base}${path}`, {
            headers: { Cookie: cookie },
          }, {
            ...(env as object),
            SENTRY_AUTH_DSN: "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
          } as never, { props: {}, waitUntil, passThroughOnException: () => {} });
          expect(response.status).toBe(path.startsWith("/api/") ? 500 : 503);
          expect(response.headers.get("set-cookie")).toBeNull();
          const body = await response.text();
          expect(body).not.toMatch(/Client was closed|distinct session cleanup|session_token/);
          await settle();
          expect(close).toHaveBeenCalledOnce();
          expect(events).toHaveLength(1);
          expect(events[0]).toContain("auth.session_read");
          expect(events[0]).toContain("Client was closed and is not queryable");
          expect(events[0]).toContain("distinct session cleanup failure");
          expect(events[0]).not.toMatch(/SELECT|select |params:|private-session-cleanup|PrivatePassword123/);
          expect(events[0]).not.toContain(email);
          expect(events[0]).not.toContain(cookie);
        });
      } finally {
        connect.mockRestore();
        close.mockRestore();
      }
    },
  );

  it("keeps absent, invalid and expired session reads quiet", async () => {
    const email = `quiet-session-${newUuidV7()}@example.invalid`;
    cleanupEmails.push(email);
    const { admission } = await createBetaAdmission(db, { email });
    cleanupAdmissionIds.push(admission.id);
    const signup = await createAuth(env, db).api.signUpEmail({
      body: { name: "Quiet session", email, password: "PrivatePassword123!" },
      asResponse: true,
    });
    expect(signup.status).toBe(200);
    const { user } = await signup.json() as { user: { id: string } };
    await db.update(schema.session).set({ expiresAt: new Date(0) }).where(eq(schema.session.userId, user.id));
    await authEvidence(async (captureFailure, events, settle) => {
      const auth = createAuth(env, db, { captureFailure });
      for (const cookie of ["", "better-auth.session_token=invalid-signature", sessionCookie(signup)]) {
        const headers = new Headers({ Cookie: cookie });
        expect(await auth.api.getSession({ headers, query: { disableCookieCache: true } })).toBeNull();
        const response = await auth.handler(new Request(`${base}/api/auth/get-session?disableCookieCache=true`, { headers }));
        expect(response.status).toBe(200);
        expect(await response.json()).toBeNull();
      }
      await settle();
      expect(events).toHaveLength(0);
    });
  });

  it.each(["user", "session"] as const)(
    "captures a committed %s after-hook failure once through the real framework and later converges the workspace",
    async (target) => {
      await authEvidence(async (captureFailure, events, settle) => {
        const email = `evidence-${newUuidV7()}@example.invalid`,
          password = "PrivatePassword123!";
        cleanupEmails.push(email);
        const { admission } = await createBetaAdmission(db, { email });
        cleanupAdmissionIds.push(admission.id);
        let fail = true,
          calls = 0;
        const ensureWorkspace: typeof ensureUserWorkspace = async (...args) => {
          calls++;
          if (fail && calls === (target === "user" ? 1 : 2))
            throw new Error(
              `distinct post-commit workspace connection refused password=${password}`,
            );
          return ensureUserWorkspace(...args);
        };
        const auth = createAuth(env, db, { ensureWorkspace, captureFailure });
        const response = await auth.handler(
          new Request(`${base}/api/auth/sign-up/email`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: base },
            body: JSON.stringify({ name: "Evidence", email, password }),
          }),
        );
        expect(response.status).toBeGreaterThanOrEqual(400);
        await settle();
        expect(events).toHaveLength(1);
        expect(events[0]).toContain(
          "distinct post-commit workspace connection refused",
        );
        expect(events[0]).toContain(`admission.${target}_after`);
        expect(events[0]).not.toContain(password);
        const [user] = await db
          .select()
          .from(schema.user)
          .where(eq(schema.user.email, email));
        expect(user).toBeDefined();
        if (target === "user")
          expect(await resolveUserWorkspace(db, user!.id)).toBeNull();
        else {
          expect(await resolveUserWorkspace(db, user!.id)).toBeTruthy();
          expect(
            await db
              .select()
              .from(schema.session)
              .where(eq(schema.session.userId, user!.id)),
          ).toHaveLength(1);
        }
        fail = false;
        // Deliberate independent sign-in is the established recovery, not automatic signup replay.
        await auth.api.signInEmail({ body: { email, password } });
        expect(await resolveUserWorkspace(db, user!.id)).toBeTruthy();
        await settle();
        expect(events).toHaveLength(1);
      });
    },
  );

  it("keeps missing, expired, revoked, consumed admissions and invalid credentials quiet through Better Auth", async () => {
    await authEvidence(async (captureFailure, events, settle) => {
      const auth = createAuth(env, db, { captureFailure });
      for (const state of [
        "missing",
        "expired",
        "revoked",
        "consumed",
      ] as const) {
        const email = `quiet-${state}-${newUuidV7()}@example.invalid`;
        cleanupEmails.push(email);
        if (state !== "missing") {
          const { admission } = await createBetaAdmission(db, { email });
          cleanupAdmissionIds.push(admission.id);
          if (state === "expired")
            await db
              .update(schema.betaAdmissions)
              .set({ expiresAt: new Date(0) })
              .where(eq(schema.betaAdmissions.id, admission.id));
          if (state === "revoked") await revokeBetaAdmission(db, admission.id);
          if (state === "consumed")
            await db
              .update(schema.betaAdmissions)
              .set({ consumedAt: new Date() })
              .where(eq(schema.betaAdmissions.id, admission.id));
        }
        const response = await auth.handler(
          new Request(`${base}/api/auth/sign-up/email`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: base },
            body: JSON.stringify({
              name: "Quiet",
              email,
              password: "PrivatePassword123!",
            }),
          }),
        );
        expect(response.status).toBe(403);
        expect(await response.text()).not.toContain(email);
      }
      const response = await auth.handler(
        new Request(`${base}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: base },
          body: JSON.stringify({
            email: "absent@example.invalid",
            password: "PrivatePassword123!",
          }),
        }),
      );
      expect(response.status).toBe(401);
      await settle();
      expect(events).toHaveLength(0);
    });
  });

  it.each(["api", "page", "redirect", "both"] as const)(
    "request-owned %s close failure preserves committed state, cookies/redirect and one terminal SDK occurrence",
    async (mode) => {
      const email = `close-${mode}-${newUuidV7()}@example.invalid`;
      cleanupEmails.push(email);
      const { admission } = await createBetaAdmission(db, { email });
      cleanupAdmissionIds.push(admission.id);
      let cookie = "";
      if (mode === "redirect") {
        const signup = await createAuth(env, db).api.signUpEmail({
          body: { name: "Close", email, password: "PrivatePassword123!" },
          asResponse: true,
        });
        cookie = sessionCookie(signup);
      }
      const pending: Promise<unknown>[] = [],
        events: string[] = [],
        closes: ReturnType<typeof vi.fn>[] = [];
      const fetch = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (_url, init) => {
          events.push(String(init?.body ?? ""));
          return new Response("", { status: 200 });
        });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const originalScope = dbModule.withConnectedDatabase;
      const database = vi
        .spyOn(dbModule, "withConnectedDatabase")
        .mockImplementation((input, action, report) =>
          originalScope(input, action, report, (connectionString) => {
            const client = new Client({ connectionString });
            const end = client.end.bind(client);
            const close = vi.fn(async () => {
              await end();
              throw new Error("distinct owned Auth database close rejected password=private-close-password");
            });
            vi.spyOn(client, "end").mockImplementation(close);
            closes.push(close);
            return client;
          }),
        );
      const workspace =
        mode === "both"
          ? vi
              .spyOn(dbModule, "ensureUserWorkspace")
              .mockRejectedValueOnce(
                new Error(
                  "distinct committed Auth action failure password=private-action-password",
                ),
              )
          : undefined;
      try {
        const signup = mode !== "redirect";
        const body = { name: "Close", email, password: "PrivatePassword123!" };
        const response = await createAuthApp().request(
          `${base}${mode === "page" ? "/sign-up" : mode === "redirect" ? "/sign-out" : "/api/auth/sign-up/email"}`,
          {
            method: "POST",
            headers: {
              Origin: base,
              "Content-Type":
                mode === "page" || mode === "redirect"
                  ? "application/x-www-form-urlencoded"
                  : "application/json",
              ...(cookie ? { Cookie: cookie } : {}),
            },
            body:
              mode === "page"
                ? new URLSearchParams(body).toString()
                : mode === "redirect"
                  ? ""
                  : JSON.stringify(body),
          },
          {
            ...(env as object),
            SENTRY_AUTH_DSN:
              "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
          } as never,
          {
            props: {},
            waitUntil: (work) => {
              pending.push(work);
            },
            passThroughOnException: () => {},
          },
        );
        expect(response.status).toBe(
          mode === "redirect" ? 303 : mode === "both" ? 500 : 200,
        );
        for (const close of closes) expect(close).toHaveBeenCalledOnce();
        expect(closes).toHaveLength(mode === "page" ? 2 : 1);
        await Promise.all(pending);
        expect(events).toHaveLength(1);
        expect(log).toHaveBeenCalledOnce();
        expect(events[0]).toContain(
          "distinct owned Auth database close rejected",
        );
        expect(events[0]).not.toMatch(
          /private-close-password|private-action-password|PrivatePassword123|session_token=/,
        );
        const [user] = await db
          .select()
          .from(schema.user)
          .where(eq(schema.user.email, email));
        expect(user).toBeDefined();
        if (mode === "both") {
          expect(events[0]).toContain("distinct committed Auth action failure");
          expect(await resolveUserWorkspace(db, user!.id)).toBeNull();
        } else if (signup) {
          expect(response.headers.get("set-cookie")).toContain("session_token");
          const session = await createAuth(env, db).api.getSession({
            headers: new Headers({ Cookie: sessionCookie(response) }),
          });
          expect(session?.user.id).toBe(user!.id);
          expect(await resolveUserWorkspace(db, user!.id)).toBeTruthy();
        } else {
          expect(response.headers.get("Location")).toBe("/sign-in");
          expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
          expect(
            await createAuth(env, db).api.getSession({
              headers: new Headers({ Cookie: cookie }),
            }),
          ).toBeNull();
        }
      } finally {
        await Promise.all(pending);
        database.mockRestore();
        workspace?.mockRestore();
        fetch.mockRestore();
        log.mockRestore();
      }
    },
  );
});
