import {
  checkUserAdmission,
  createBetaAdmission,
  createDb,
  ensureUserWorkspace,
  resolveUserWorkspace,
  revokeBetaAdmission,
  schema,
  verifyBetaAdmission,
} from "@vibeeasy/db";
import { newUuidV7 } from "@vibeeasy/contracts";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { createAuth } from "../src/auth.js";
import app from "../src/index.js";

const base = "http://localhost:8788";
const resource = "http://localhost:8787/mcp";
const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: base,
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: resource,
} as never;
const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});

const cleanupEmails: string[] = [];
const cleanupAdmissionIds: string[] = [];

async function request(path: string, init: RequestInit = {}) {
  return app.request(`${base}${path}`, init, env);
}

function sessionCookie(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("Auth Worker Beta Admission Lifecycle (integration)", () => {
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
    await db.$client.end();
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
});
