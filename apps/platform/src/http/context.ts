import type { ParsedPreviewHost } from "@vibeeasy/contracts";
import { createDb, type Database } from "@vibeeasy/db";
import type { Context } from "hono";
import { type Env, getQuotaPolicy } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import { ProjectsService } from "../projects/service.js";
import {
  createSessionVerifier,
  type SessionVerifier,
} from "./session-verifier.js";

export type Actor = Principal;

export type AppBindings = {
  Bindings: Env;
  Variables: { telemetry: Telemetry; projectPreview?: ParsedPreviewHost };
};

export type AppContext = Context<AppBindings>;

export async function resolvePrincipal(
  c: AppContext,
  verifier: SessionVerifier = createSessionVerifier(c.env),
): Promise<Principal | null> {
  const existing = (c.var as unknown as { actor?: Principal })?.actor;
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

  const db = createDb(c.env);
  try {
    const github = {
      ensureRepository: (
        projectId: string,
        name: string,
        sourceRepository: string,
      ) =>
        createGitHubClient(c.env).ensureRepository(
          projectId,
          name,
          sourceRepository,
        ),
    };
    const currentTelemetry = c.get("telemetry");
    if (currentTelemetry) {
      c.set(
        "telemetry",
        currentTelemetry.child({ actor_id: String(principal.userId) }),
      );
    }

    return await action(
      db,
      new ProjectsService(db, github, getQuotaPolicy(c.env).projects),
      principal,
    );
  } finally {
    await db.$client.end();
  }
}

export const withActor = withPrincipal;
