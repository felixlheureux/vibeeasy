import { z } from "zod";
import { PUBLIC_SIGNUP_ENABLED } from "../../shared/auth-policy";
import { AUTH_EMAIL_LIMIT, AUTH_NAME_LIMIT } from "../../shared/contracts/auth";
import { createAuth } from "../auth";
import type { AppBindings } from "../env";
import {
  CLAIM_LIFETIME_MS,
  FirstUserInputSchema,
  STORED_PASSWORD_HASH_BYTES,
} from "./protocol";

export type FirstUserStatus =
  | { state: "available" | "unavailable" | "unknown" }
  | { state: "created"; user: { id: string; email: string } };
// One statement sees a coherent D1 snapshot. No cached/replicated product truth.
export async function inspectFirstUser(
  env: AppBindings,
): Promise<FirstUserStatus> {
  if (PUBLIC_SIGNUP_ENABLED) return { state: "unavailable" };
  const row = await env.DB.withSession("first-primary")
    .prepare(`SELECT substr(c.token, 1, 37) AS token,
    substr(c.email, 1, ${AUTH_EMAIL_LIMIT + 1}) AS email,
    substr(c.name, 1, ${AUTH_NAME_LIMIT + 1}) AS name, c.expires_at, c.completed,
    substr(u.id, 1, 37) AS id, substr(u.email, 1, ${AUTH_EMAIL_LIMIT + 1}) AS user_email,
    substr(u.name, 1, ${AUTH_NAME_LIMIT + 1}) AS user_name, substr(u.role, 1, 5) AS role,
    EXISTS (SELECT 1 FROM user) AS users,
    (SELECT count(*) FROM account WHERE user_id = u.id AND account_id = u.id AND provider_id = 'credential' AND password IS NOT NULL AND length(CAST(password AS BLOB)) BETWEEN 1 AND ${STORED_PASSWORD_HASH_BYTES}) AS credentials
    FROM (SELECT 1) LEFT JOIN first_user_claim c ON c.slot = 1
    LEFT JOIN user u ON u.bootstrap_claim = c.token`)
    .first<{
      token: string | null;
      email: string | null;
      name: string | null;
      expires_at: number | null;
      completed: number | null;
      id: string | null;
      user_email: string | null;
      user_name: string | null;
      role: string | null;
      users: number;
      credentials: number;
    }>();
  if (!row) return { state: "unknown" };
  if (row.token === null)
    return { state: row.users ? "unavailable" : "available" };
  const identity = FirstUserInputSchema.omit({ password: true }).safeParse({
    email: row.email,
    name: row.name,
  });
  if (
    !identity.success ||
    identity.data.email !== row.email ||
    identity.data.name !== row.name ||
    !z.uuid().safeParse(row.token).success ||
    !Number.isSafeInteger(row.expires_at) ||
    ![0, 1].includes(row.completed ?? -1)
  )
    return { state: "unknown" };
  if (
    row.id === row.token &&
    row.user_email !== null &&
    row.user_email === row.email &&
    row.user_name === row.name &&
    row.role === "user" &&
    row.credentials === 1
  ) {
    return {
      state: "created",
      user: { id: row.id, email: row.user_email },
    };
  }
  if (row.id || row.completed || row.users) return { state: "unknown" };
  return {
    state: (row.expires_at ?? 0) <= Date.now() ? "available" : "unknown",
  };
}
// Never declare submitted credentials created merely because another attempt won.
// Better Auth verifies equivalence against its own durable credential hash.
async function inspectSubmission(
  env: AppBindings,
  input: { email: string; name: string; password: string },
): Promise<FirstUserStatus> {
  const status = await inspectFirstUser(env);
  if (status.state !== "created") return status;
  if (status.user.email !== input.email) return { state: "unavailable" };
  const row = await env.DB.withSession("first-primary")
    .prepare(`SELECT substr(u.name, 1, ${AUTH_NAME_LIMIT + 1}) AS name, a.password FROM user u
    JOIN account a ON a.user_id = u.id AND a.provider_id = 'credential' WHERE u.id = ? AND length(CAST(a.password AS BLOB)) <= ${STORED_PASSWORD_HASH_BYTES}`)
    .bind(status.user.id)
    .first<{ name: string; password: string }>();
  if (!row) return { state: "unknown" };
  const context = await createAuth(env).$context;
  if (
    row.name !== input.name ||
    !(await context.password.verify({
      hash: row.password,
      password: input.password,
    }))
  )
    return { state: "unavailable" };
  return status;
}
export async function createFirstUser(
  env: AppBindings,
  raw: unknown,
): Promise<FirstUserStatus> {
  const input = FirstUserInputSchema.parse(raw);
  if (PUBLIC_SIGNUP_ENABLED) return { state: "unavailable" };
  const before = await inspectFirstUser(env);
  if (before.state !== "available") return inspectSubmission(env, input);
  const token = crypto.randomUUID();
  const now = Date.now();
  // Only empty expired intent may be replaced. FK on Better Auth's user insert
  // rejects every stale token even if an old handler resumes after replacement.
  const [, admitted] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM first_user_claim WHERE completed = 0 AND expires_at <= ?
      AND NOT EXISTS (SELECT 1 FROM user)`).bind(now),
    env.DB.prepare(`INSERT OR IGNORE INTO first_user_claim(slot, token, email, name, expires_at, completed)
      SELECT 1, ?, ?, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM user) RETURNING token`).bind(
      token,
      input.email,
      input.name,
      now + CLAIM_LIFETIME_MS,
    ),
  ]);
  if (admitted.results.length !== 1) return inspectSubmission(env, input);
  try {
    await createAuth(env, token).api.createUser({
      body: { ...input, role: "user" },
    });
  } catch {
    // Never release an uncertain claim or retry credentials. Inspection reports
    // partial user/account writes as unknown; empty claims recover after expiry.
  }
  return inspectSubmission(env, input);
}
