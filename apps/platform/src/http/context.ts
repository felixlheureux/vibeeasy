import { createDb, type Database } from "@vibeeasy/db";
import type { Context } from "hono";
import { type Actor, AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import type { Telemetry } from "../observability.js";

export type AppBindings = {
  Bindings: Env;
  Variables: { telemetry: Telemetry };
};

export type AppContext = Context<AppBindings>;

export async function resolveActor(c: AppContext): Promise<Actor | null> {
  const cookie = c.req.header("cookie");
  const authHeader = c.req.header("authorization");
  if (!cookie && !authHeader) return null;

  const authUrl = c.env.BETTER_AUTH_URL ?? "http://localhost:8788";
  const sessionUrl = new URL("/api/auth/get-session", authUrl);
  const requestHeaders = new Headers();
  if (cookie) requestHeaders.set("cookie", cookie);
  if (authHeader) requestHeaders.set("authorization", authHeader);

  try {
    const authService = (
      c.env as { AUTH?: { fetch: (req: Request) => Promise<Response> } }
    ).AUTH;
    const response = authService
      ? await authService.fetch(
          new Request(sessionUrl, { headers: requestHeaders }),
        )
      : await fetch(sessionUrl, { headers: requestHeaders });

    if (!response.ok) return null;
    const data = (await response.json()) as { user?: { id?: string } } | null;
    if (!data?.user?.id) return null;
    return { userId: data.user.id };
  } catch {
    return null;
  }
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
