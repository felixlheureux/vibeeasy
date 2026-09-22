import { createDb, type Database } from "@vibeeasy/db";
import type { Context } from "hono";
import { type Actor, AppsService } from "../apps/service.js";
import { createAuth } from "../auth/auth.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import type { Telemetry } from "../observability.js";

export type AppBindings = {
  Bindings: Env;
  Variables: { telemetry: Telemetry };
};

export type AppContext = Context<AppBindings>;

export async function withActor<T>(
  c: AppContext,
  action: (db: Database, service: AppsService, actor: Actor) => Promise<T>,
): Promise<T> {
  const db = createDb(c.env);
  try {
    const session = await createAuth(c.env, db).api.getSession({
      headers: c.req.raw.headers,
    });
    if (!session?.user?.id) throw new VibeEasyError("auth.required");

    const github = {
      ensureRepository: (appId: string, name: string) =>
        createGitHubClient(c.env).ensureRepository(appId, name),
    };
    const actor = { userId: session.user.id };
    c.set("telemetry", c.get("telemetry").child({ actor_id: actor.userId }));

    return await action(db, new AppsService(db, github), actor);
  } finally {
    await db.$client.end();
  }
}
