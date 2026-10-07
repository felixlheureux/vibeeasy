import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { createFirstUser, inspectFirstUser } from "../accounts/first-user";
import {
  inspectRecovery,
  resetFirstUserPassword,
} from "../accounts/password-recovery";
import {
  type Envelope,
  EnvelopeSchema,
  FirstUserInputSchema,
  INTERNAL_ACCOUNT_BODY_BYTES,
  ResetPasswordInputSchema,
  verifyEnvelope,
} from "../accounts/protocol";
import type { AppEnv } from "../env";

export const internalAccountsRoutes = new Hono<AppEnv>();
internalAccountsRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});
internalAccountsRoutes.use(
  "*",
  bodyLimit({
    maxSize: INTERNAL_ACCOUNT_BODY_BYTES,
    onError: (c) => c.json({ error: { code: "invalid_input" } }, 413),
  }),
);
internalAccountsRoutes.post("/first-user", async (c) => {
  let envelope: Envelope;
  try {
    if (c.req.header("Content-Type") !== "application/json") throw new Error();
    envelope = EnvelopeSchema.parse(await c.req.json());
    if (
      !c.env.VIBEEASY_INTERNAL_ACCOUNTS ||
      !(await verifyEnvelope(
        envelope,
        JSON.parse(c.env.VIBEEASY_INTERNAL_ACCOUNTS),
        new URL(c.req.url),
        Date.now(),
      )) ||
      envelope.origin !== c.env.VIBEEASY_APP_ORIGIN
    )
      throw new Error();
    if (envelope.operation === "create")
      FirstUserInputSchema.parse(envelope.body);
    else if (envelope.operation === "reset")
      ResetPasswordInputSchema.parse(envelope.body);
    else z.strictObject({}).parse(envelope.body);
  } catch {
    return c.json({ error: { code: "unauthenticated" } }, 401);
  }
  // A failed/uncertain nonce write never admits work. Fresh signed status is the
  // recovery path; a consumed nonce never becomes a mutation retry token.
  try {
    const [, consumed] = await c.env.DB.batch([
      c.env.DB.prepare(
        "DELETE FROM internal_account_nonce WHERE expires_at <= ?",
      ).bind(Date.now()),
      c.env.DB.prepare(
        `INSERT INTO internal_account_nonce(nonce, expires_at)
         SELECT ?, ? WHERE ? > CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
         RETURNING nonce`,
      ).bind(envelope.nonce, envelope.expires_at, envelope.expires_at),
    ]);
    if (consumed.results.length !== 1)
      return c.json({ error: { code: "unauthenticated" } }, 401);
  } catch {
    return c.json({ state: "unknown" }, 409);
  }
  try {
    const status =
      envelope.operation === "status"
        ? {
            ...(await inspectFirstUser(c.env)),
            recovery: await inspectRecovery(c.env),
          }
        : envelope.operation === "reset"
          ? await resetFirstUserPassword(c.env, envelope.body)
          : await createFirstUser(c.env, envelope.body);
    return c.json(status);
  } catch {
    return c.json({ state: "unknown" }, 503);
  }
});
