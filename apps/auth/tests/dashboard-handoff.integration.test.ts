import { newUuidV7 } from "@vibeeasy/contracts";
import {
  createBetaAdmission,
  createDb,
  resolveUserWorkspace,
  revokeBetaAdmission,
  schema,
} from "@vibeeasy/db";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createAuth } from "../src/auth.js";
import {
  DashboardHandoffService,
  handoffNonce,
  HandoffRejected,
} from "../src/dashboard-handoff.js";
import app from "../src/index.js";

const audience = "https://dash.example.invalid";
const base = "https://auth.example.invalid";
const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: base,
  DASHBOARD_URL: audience,
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: "https://platform.example.invalid/mcp",
} as never;
const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const otherDb = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const service = () =>
  new DashboardHandoffService(db, createAuth(env, db), audience);
const otherService = () =>
  new DashboardHandoffService(otherDb, createAuth(env, otherDb), audience);
const owned: {
  email: string;
  id: string;
  admission: string;
  headers: Headers;
}[] = [];
const intentIds: string[] = [];

async function pending(headers = new Headers()) {
  const browserProof = handoffNonce();
  const authProof = handoffNonce();
  const intent = await service().start(
    { browserProof, audience, returnPath: "/getting-started?assistant=gemini" },
    headers,
  );
  intentIds.push(intent);
  await service().bind(intent, authProof);
  return { intent, browserProof, authProof };
}
async function ready(headers = owned[0]!.headers) {
  const pendingIntent = await pending();
  const receipt = await service().complete(
    pendingIntent.intent,
    pendingIntent.authProof,
    headers,
  );
  return { ...pendingIntent, receipt, audience };
}

describe("Auth-owned dashboard continuation with PostgreSQL single consumption", () => {
  beforeAll(async () => {
    for (let index = 0; index < 3; index++) {
      const email = `handoff-${newUuidV7()}@example.invalid`;
      const { admission } = await createBetaAdmission(db, { email });
      const signup = await app.request(
        `${base}/api/auth/sign-up/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: base },
          body: JSON.stringify({
            name: "Handoff fixture",
            email,
            password: "valid-fixture-password",
          }),
        },
        env,
      );
      expect(signup.status).toBe(200);
      const headers = new Headers({
        Cookie: signup.headers
          .getSetCookie()
          .map((cookie) => cookie.split(";")[0])
          .join("; "),
      });
      const user = await db.query.user.findFirst({
        where: eq(schema.user.email, email),
      });
      owned.push({ email, id: user!.id, admission: admission.id, headers });
    }
  });
  afterAll(async () => {
    if (intentIds.length)
      await db
        .delete(schema.dashboardHandoffs)
        .where(inArray(schema.dashboardHandoffs.id, intentIds));
    for (const actor of owned) {
      const workspace = await resolveUserWorkspace(db, actor.id);
      if (workspace)
        await db
          .delete(schema.workspaces)
          .where(eq(schema.workspaces.id, workspace.id));
      await db.delete(schema.user).where(eq(schema.user.id, actor.id));
      await db
        .delete(schema.betaAdmissions)
        .where(eq(schema.betaAdmissions.id, actor.admission));
    }
    await Promise.all([db.$client.end(), otherDb.$client.end()]);
  });

  it("rejects wrong audience, browser proof, Auth browser, receipt and live account before a valid consume", async () => {
    const input = await ready();
    await expect(
      service().bind(input.intent, handoffNonce()),
    ).rejects.toBeInstanceOf(HandoffRejected);
    for (const changed of [
      { audience: "https://evil.example.invalid" },
      { browserProof: handoffNonce() },
      { receipt: handoffNonce() },
    ]) {
      await expect(
        service().redeem({ ...input, ...changed }, new Headers()),
      ).rejects.toBeInstanceOf(HandoffRejected);
    }
    await expect(
      service().redeem(input, owned[1]!.headers),
    ).rejects.toBeInstanceOf(HandoffRejected);
    const result = await otherService().redeem(input, new Headers());
    expect(result.returnPath).toBe("/getting-started?assistant=gemini");
    expect(result.cookies.length).toBeGreaterThan(0);
    expect(
      result.cookies.every(
        (cookie) =>
          /;\s*HttpOnly/i.test(cookie) &&
          /;\s*Secure/i.test(cookie) &&
          !/;\s*Domain=/i.test(cookie),
      ),
    ).toBe(true);
    await expect(service().redeem(input, new Headers())).rejects.toBeInstanceOf(
      HandoffRejected,
    );
  });

  it("admits exactly one concurrent redeemer across independent DB clients/Auth instances", async () => {
    const input = await ready();
    const results = await Promise.allSettled([
      service().redeem(input, new Headers()),
      otherService().redeem(input, new Headers()),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
  });

  it("fences concurrent completion, mismatched original account and expired intent", async () => {
    const input = await pending(owned[0]!.headers);
    await expect(
      service().complete(input.intent, input.authProof, owned[1]!.headers),
    ).rejects.toBeInstanceOf(HandoffRejected);
    const results = await Promise.allSettled([
      service().complete(input.intent, input.authProof, owned[0]!.headers),
      otherService().complete(input.intent, input.authProof, owned[0]!.headers),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const expired = await ready();
    await db
      .update(schema.dashboardHandoffs)
      .set({ expiresAt: new Date(0) })
      .where(eq(schema.dashboardHandoffs.id, expired.intent));
    await expect(
      service().redeem(expired, new Headers()),
    ).rejects.toBeInstanceOf(HandoffRejected);
  });

  it("recovers a lost response by inspection/fresh intent and rejects modified durable destinations", async () => {
    const input = await ready();
    await service().redeem(input, new Headers()); // deliberately discard the committed response
    await expect(
      otherService().redeem(input, new Headers()),
    ).rejects.toBeInstanceOf(HandoffRejected);
    const inspected = await createAuth(env, otherDb).api.getSession({
      headers: owned[0]!.headers,
    });
    expect(inspected?.user.id).toBe(owned[0]!.id);
    const fresh = await ready();
    expect((await otherService().redeem(fresh, new Headers())).returnPath).toBe(
      "/getting-started?assistant=gemini",
    );
    const tampered = await ready();
    await db
      .update(schema.dashboardHandoffs)
      .set({ returnPath: "//evil.example.invalid" })
      .where(eq(schema.dashboardHandoffs.id, tampered.intent));
    await expect(
      service().redeem(tampered, new Headers()),
    ).rejects.toBeInstanceOf(HandoffRejected);
  });

  it("fails closed for revoked admission and expired/deleted SDK sessions, including cookies on SDK errors", async () => {
    const revoked = await ready(owned[2]!.headers);
    await revokeBetaAdmission(db, owned[2]!.admission);
    const denied = await app.request(
      `${base}/dashboard-handoff/redeem`,
      {
        method: "POST",
        headers: { Origin: base, "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: revoked.intent,
          receipt: revoked.receipt,
          browserProof: revoked.browserProof,
          audience,
        }),
      },
      env,
    );
    expect(denied.status).toBe(401);
    expect(denied.headers.has("Set-Cookie")).toBe(false);
    expect(await denied.text()).not.toContain("one_time_token");
    const expired = await ready(owned[1]!.headers);
    await db
      .update(schema.session)
      .set({ expiresAt: new Date(0) })
      .where(eq(schema.session.userId, owned[1]!.id));
    await expect(
      service().redeem(expired, new Headers()),
    ).rejects.toBeInstanceOf(HandoffRejected);
    const deleted = await ready();
    await db
      .delete(schema.session)
      .where(eq(schema.session.userId, owned[0]!.id));
    await expect(
      service().redeem(deleted, new Headers()),
    ).rejects.toBeInstanceOf(HandoffRejected);
  });

  it("does not expose the SDK token APIs through HTTP, even with a valid session", async () => {
    const login = await app.request(
      `${base}/api/auth/sign-in/email`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({
          email: owned[0]!.email,
          password: "valid-fixture-password",
        }),
      },
      env,
    );
    expect(login.status).toBe(200);
    const headers = new Headers({
      Cookie: login.headers
        .getSetCookie()
        .map((cookie) => cookie.split(";")[0])
        .join("; "),
    });
    expect(
      (await createAuth(env, db).api.getSession({ headers }))?.user.id,
    ).toBe(owned[0]!.id);
    for (const path of ["generate", "verify"]) {
      const response = await app.request(
        `${base}/api/auth/one-time-token/${path}`,
        {
          method: path === "generate" ? "GET" : "POST",
          headers,
        },
        env,
      );
      expect(response.status).toBe(404);
      expect(response.headers.has("Set-Cookie")).toBe(false);
    }
  });
});
