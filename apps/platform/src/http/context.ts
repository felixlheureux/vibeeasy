import { createDb, type Database } from "@vibeeasy/db";
import type { Context } from "hono";
import { AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import {
  createSessionVerifier,
  type SessionVerifier,
} from "./session-verifier.js";

export type Actor = Principal;

export type AppBindings = {
  Bindings: Env;
  Variables: { telemetry: Telemetry };
};

export type AppContext = Context<AppBindings>;

export async function resolvePrincipal(
  c: AppContext,
  verifier: SessionVerifier = createSessionVerifier(c.env),
): Promise<Principal | null> {
  const result = await verifier.verify(c.req.raw);
  return result.kind === "authenticated" ? result.principal : null;
}

export const resolveActor = resolvePrincipal;

export async function withPrincipal<T>(
  c: AppContext,
  action: (
    db: Database,
    service: AppsService,
    principal: Principal,
  ) => Promise<T>,
): Promise<T> {
  const principal = await resolvePrincipal(c);
  if (!principal?.userId) throw new VibeEasyError("auth.required");

  const db = createDb(c.env);
  try {
    const github = {
      ensureRepository: (appId: string, name: string) =>
        createGitHubClient(c.env).ensureRepository(appId, name),
    };
    c.set(
      "telemetry",
      c.get("telemetry").child({ actor_id: String(principal.userId) }),
    );

    return await action(db, new AppsService(db, github), principal);
  } finally {
    await db.$client.end();
  }
}

export const withActor = withPrincipal;
