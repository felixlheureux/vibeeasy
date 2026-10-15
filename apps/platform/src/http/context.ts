import type { Database } from "@vibeeasy/db";
import type { Context } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { type Env, getQuotaPolicy } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { requestTelemetry, type Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import { ProjectsService } from "../projects/service.js";
import {
  createSessionVerifier,
  type SessionVerifier,
} from "./session-verifier.js";

export type Actor = Principal;

export type AppBindings = {
  Bindings: Env;
  Variables: {
    telemetry: Telemetry;
    actor?: Principal;
  };
};

export type AppContext = Context<AppBindings>;

/** Keep close-only diagnostics in the request's correlation family. */
export function requestDatabaseScope(c: AppContext) {
  return createDatabaseScope(c.env, (cleanup) => {
    (c.get("telemetry") ?? requestTelemetry(c.env)).capture(cleanup);
  });
}

export async function resolvePrincipal(
  c: AppContext,
  verifier: SessionVerifier = createSessionVerifier(c.env),
): Promise<Principal | null> {
  const existing = c.var?.actor;
  if (existing) return existing;
  const result = await verifier.verify(c.req.raw);
  return result.kind === "authenticated" ? result.principal : null;
}

export const resolveActor = resolvePrincipal;

export async function withPrincipal<T>(
  c: AppContext,
  action: (
    db: Database,
    service: ProjectsService,
    principal: Principal,
  ) => Promise<T>,
): Promise<T> {
  const principal = await resolvePrincipal(c);
  if (!principal?.userId) throw new VibeEasyError("auth.required");

  return requestDatabaseScope(c)(async (db) => {
    const currentTelemetry = c.get("telemetry");
    if (currentTelemetry) {
      c.set(
        "telemetry",
        currentTelemetry.child({ actor_id: String(principal.userId) }),
      );
    }

    return await action(
      db,
      new ProjectsService(db, getQuotaPolicy(c.env).projects),
      principal,
    );
  });
}

export const withActor = withPrincipal;

/** Identity/telemetry only; Project operations own their independent DB scopes. */
export async function withActorIdentity<T>(
  c: AppContext,
  action: (principal: Principal) => Promise<T>,
): Promise<T> {
  const principal = await resolvePrincipal(c);
  if (!principal?.userId) throw new VibeEasyError("auth.required");
  const telemetry = c.get("telemetry");
  if (telemetry)
    c.set("telemetry", telemetry.child({ actor_id: String(principal.userId) }));
  return action(principal);
}
