import { createAuth } from "../auth";
import type { AppBindings } from "../env";
import { inspectFirstUser } from "./first-user";
import {
  ResetPasswordInputSchema,
  STORED_PASSWORD_HASH_BYTES,
} from "./protocol";

export async function inspectRecovery(env: AppBindings) {
  const row = await env.DB.withSession("first-primary")
    .prepare(
      "SELECT version, token IS NOT NULL AS pending FROM first_user_recovery WHERE slot = 1",
    )
    .first<{ version: number; pending: number }>();
  if (!row) return { version: 0, state: "ready" as const };
  if (!Number.isSafeInteger(row.version) || row.version < 0)
    return { state: "unknown" as const };
  return {
    version: row.version,
    state: row.pending ? ("unknown" as const) : ("ready" as const),
  };
}

export async function resetFirstUserPassword(env: AppBindings, raw: unknown) {
  const input = ResetPasswordInputSchema.parse(raw);
  const identity = await inspectFirstUser(env);
  if (identity.state !== "created")
    return { state: identity.state === "unknown" ? "unknown" : "unavailable" };
  const token = crypto.randomUUID();
  // A durable non-expiring writer: uncertainty can outlive the HTTP request.
  // Never reclaim by time or user existence, which cannot stop an old writer.
  const [, admitted] = await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO first_user_recovery(slot, version) VALUES (1, 0)",
    ),
    env.DB.prepare(`UPDATE first_user_recovery SET token = ?, version = version + 1
      WHERE slot = 1 AND token IS NULL AND version = ? RETURNING version`).bind(
      token,
      input.expected_version,
    ),
  ]);
  if (admitted.results.length !== 1) return { state: "conflict" };
  try {
    // Recheck durable identity after admission, before any credential effect.
    const current = await inspectFirstUser(env);
    if (current.state !== "created" || current.user.id !== identity.user.id)
      return { state: "unknown" };
    const auth = createAuth(env, undefined, current.user.id);
    await auth.api.recoverFirstUserPassword({
      body: { password: input.password },
    });
    const row = await env.DB.withSession("first-primary")
      .prepare(`SELECT password FROM account WHERE user_id = ? AND account_id = ?
        AND provider_id = 'credential' AND length(CAST(password AS BLOB)) BETWEEN 1 AND ${STORED_PASSWORD_HASH_BYTES}`)
      .bind(current.user.id, current.user.id)
      .first<{ password: string }>();
    const context = await auth.$context;
    if (
      !row ||
      !(await context.password.verify({
        hash: row.password,
        password: input.password,
      }))
    )
      return { state: "unknown" };
    const completed = await env.DB.prepare(
      "UPDATE first_user_recovery SET token = NULL WHERE slot = 1 AND token = ? RETURNING version",
    )
      .bind(token)
      .first<{ version: number }>();
    return completed
      ? { state: "reset", version: completed.version }
      : { state: "unknown" };
  } catch {
    // A rejected/lost provider acknowledgement cannot authorize another writer.
    // Retain the fence; manual sign-in is the credential recovery path.
    return { state: "unknown" };
  }
}
