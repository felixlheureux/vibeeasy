import { createDb, type Database } from "@vibeeasy/db";
import type { Context } from "hono";
import { type Actor, AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import type { Telemetry } from "../observability.js";
import {
  createSessionVerifier,
  type SessionVerifier,
} from "./session-verifier.js";

export type AppBindings = {
  Bindings: Env;
  Variables: { telemetry: Telemetry };
};

export type AppContext = Context<AppBindings>;

export async function resolveActor(
  c: AppContext,
  verifier: SessionVerifier = createSessionVerifier(c.env),
): Promise<Actor | null> {
  const result = await verifier.verify(c.req.raw);
  return result.kind === "authenticated" ? result.principal : null;
}

export async function withActor<T>(
  c: AppContext,
  action: (db: Database, service: AppsService, actor: Actor) => Promise<T>,
): Promise<T> {
  const actor = await resolveActor(c);
  if (!actor?.userId) throw new VibeEasyError("auth.required");

  const db = createDb(c.env);
  try {
    const github = {
      ensureRepository: (appId: string, name: string) =>
        createGitHubClient(c.env).ensureRepository(appId, name),
    };
    c.set("telemetry", c.get("telemetry").child({ actor_id: actor.userId }));

    return await action(db, new AppsService(db, github), actor);
  } finally {
    await db.$client.end();
  }
}
