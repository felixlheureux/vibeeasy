import { type Database, resolveUserWorkspace, schema } from "@vibeeasy/db";
import {
  type AppId,
  type AppInternalId,
  type AppResource,
  type AppsCursorPayload,
  type AppsListResult,
  decodeAppsCursor,
  encodeAppsCursor,
  escapeLikePattern,
  formatAppId,
  newUuidV7,
  parseAppId as protocolParseAppId,
  parseWorkspaceId as protocolParseWorkspaceId,
  type WorkspaceInternalId,
} from "@vibeeasy/protocol";
import { and, desc, eq, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import type { ManagedRepository } from "../github/client.js";
import type { Principal } from "../principal.js";

export type Actor = Principal;

export interface RepositoryProvisioner {
  ensureRepository(appId: string, name: string): Promise<ManagedRepository>;
}

/** Authoritative internal authorized app context; never exposed directly as a public wire DTO. */
export interface AuthorizedApp {
  readonly id: AppInternalId;
  readonly publicId: AppId;
  readonly workspaceId: WorkspaceInternalId;
  readonly name: string;
  readonly slug: string;
}

export type { AppResource };

export interface ListAppsOptions {
  cursor?: string;
  limit?: number;
  includeArchived?: boolean;
}

export interface SearchAppsOptions {
  query: string;
  cursor?: string;
  limit?: number;
  includeArchived?: boolean;
}

function publicApp(row: typeof schema.apps.$inferSelect): AppResource {
  return {
    id: formatAppId(row.id),
    object: "app",
    name: row.name,
    slug: row.slug,
    created_at: (row.createdAt ?? new Date()).toISOString(),
    updated_at: (row.updatedAt ?? new Date()).toISOString(),
    last_activity_at: (
      row.lastActivityAt ??
      row.updatedAt ??
      row.createdAt ??
      new Date()
    ).toISOString(),
    ...(row.archivedAt ? { archived_at: row.archivedAt.toISOString() } : {}),
  };
}

function parseWorkspaceId(value: string): WorkspaceInternalId {
  try {
    return protocolParseWorkspaceId(value);
  } catch {
    throw new VibeEasyError("request.invalid_id");
  }
}

function parseAppId(value: string): AppInternalId {
  try {
    return protocolParseAppId(value);
  } catch {
    throw new VibeEasyError("request.invalid_id");
  }
}

function normalizeName(value: string): { name: string; slug: string } {
  const name = value.trim();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (name.length < 2 || name.length > 80 || slug.length < 2)
    throw new VibeEasyError("request.validation_failed");
  return { name, slug };
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function pendingAppId(value: unknown): string {
  if (
    typeof value !== "object" ||
    value === null ||
    !("appId" in value) ||
    typeof value.appId !== "string"
  )
    throw new Error("Idempotency record has no app ID");
  return value.appId;
}

export class AppsService {
  constructor(
    private readonly db: Database,
    private readonly github: RepositoryProvisioner,
  ) {}

  private async requireMember(
    workspaceId: string,
    actor: Actor,
  ): Promise<void> {
    const [member] = await this.db
      .select({ userId: schema.workspaceMembers.userId })
      .from(schema.workspaceMembers)
      .where(
        and(
          eq(schema.workspaceMembers.workspaceId, workspaceId),
          eq(schema.workspaceMembers.userId, actor.userId),
        ),
      )
      .limit(1);
    if (!member) throw new VibeEasyError("workspace.not_found");
  }

  async create(
    actor: Actor,
    input: { workspace_id: string; name: string; idempotency_key: string },
  ): Promise<AppResource> {
    const workspaceId = parseWorkspaceId(input.workspace_id);
    const { name, slug } = normalizeName(input.name);
    const key = input.idempotency_key;
    if (!key || key.length > 255)
      throw new VibeEasyError("request.validation_failed");
    await this.requireMember(workspaceId, actor);
    const requestHash = await fingerprint({ workspaceId, name });
    const scope = and(
      eq(schema.idempotencyKeys.workspaceId, workspaceId),
      eq(schema.idempotencyKeys.actorId, actor.userId),
      eq(schema.idempotencyKeys.operation, "apps.create"),
      eq(schema.idempotencyKeys.key, key),
    );

    let appId: string;
    try {
      appId = await this.db.transaction(async (tx) => {
        const proposedId = newUuidV7();
        const [claim] = await tx
          .insert(schema.idempotencyKeys)
          .values({
            id: newUuidV7(),
            workspaceId,
            actorId: actor.userId,
            operation: "apps.create",
            key,
            requestHash,
            responseJson: { appId: proposedId },
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          })
          .onConflictDoNothing()
          .returning({ id: schema.idempotencyKeys.id });
        if (!claim) {
          const [prior] = await tx
            .select()
            .from(schema.idempotencyKeys)
            .where(scope)
            .limit(1);
          if (!prior) throw new Error("Idempotency claim disappeared");

          if (prior.expiresAt <= new Date()) {
            // Reclaim expired idempotency key
            await tx
              .delete(schema.idempotencyKeys)
              .where(eq(schema.idempotencyKeys.id, prior.id));
            await tx.insert(schema.idempotencyKeys).values({
              id: newUuidV7(),
              workspaceId,
              actorId: actor.userId,
              operation: "apps.create",
              key,
              requestHash,
              responseJson: { appId: proposedId },
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            });
            await tx
              .insert(schema.apps)
              .values({ id: proposedId, workspaceId, name, slug });
            return proposedId;
          }

          if (prior.requestHash !== requestHash)
            throw new VibeEasyError("request.idempotency_conflict");
          return pendingAppId(prior.responseJson);
        }
        await tx
          .insert(schema.apps)
          .values({ id: proposedId, workspaceId, name, slug });
        return proposedId;
      });
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      )
        throw new VibeEasyError("app.slug_conflict");
      throw error;
    }

    const repository = await this.github.ensureRepository(appId, name);
    await this.db.transaction(async (tx) => {
      await tx
        .insert(schema.repositories)
        .values({
          id: newUuidV7(),
          appId,
          fullName: repository.fullName,
          providerRepositoryNumber: repository.id,
        })
        .onConflictDoNothing();
      const [stored] = await tx
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, appId))
        .limit(1);
      if (!stored || stored.fullName !== repository.fullName)
        throw new Error("App repository identity conflict");
      await tx
        .update(schema.idempotencyKeys)
        .set({ statusCode: 201 })
        .where(scope);
    });

    const [app] = await this.db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.id, appId))
      .limit(1);
    if (!app) throw new Error("Created app disappeared");
    return publicApp(app);
  }

  async getAuthorizedApp(
    actor: Actor,
    publicId: string | AppId,
  ): Promise<AuthorizedApp> {
    const appId = parseAppId(publicId);
    const [app] = await this.db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.id, appId))
      .limit(1);
    if (!app) throw new VibeEasyError("app.not_found");
    await this.requireMember(app.workspaceId, actor);
    return {
      id: app.id as AppInternalId,
      publicId: formatAppId(app.id),
      workspaceId: app.workspaceId as WorkspaceInternalId,
      name: app.name,
      slug: app.slug,
    };
  }

  async get(actor: Actor, publicId: string | AppId): Promise<AppResource> {
    const appId = parseAppId(publicId);
    const [app] = await this.db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.id, appId))
      .limit(1);
    if (!app) throw new VibeEasyError("app.not_found");
    await this.requireMember(app.workspaceId, actor);
    return publicApp(app);
  }

  private async queryApps(
    actor: Actor,
    options?: {
      query?: string;
      cursor?: string;
      limit?: number;
      includeArchived?: boolean;
    },
  ): Promise<AppsListResult> {
    const workspace = await resolveUserWorkspace(this.db, actor.userId);
    if (!workspace) throw new VibeEasyError("workspace.not_found");
    const workspaceId = workspace.id;

    const rawLimit = options?.limit ?? 20;
    if (
      typeof rawLimit !== "number" ||
      rawLimit < 1 ||
      rawLimit > 100 ||
      !Number.isInteger(rawLimit)
    ) {
      throw new VibeEasyError("request.validation_failed");
    }
    const limit = rawLimit;

    let normalizedQuery: string | undefined;
    if (options?.query !== undefined) {
      const trimmed = options.query.trim();
      if (!trimmed || trimmed.length > 100) {
        throw new VibeEasyError("request.validation_failed");
      }
      normalizedQuery = trimmed;
    }

    let cursorPayload: AppsCursorPayload | null = null;
    if (options?.cursor !== undefined) {
      cursorPayload = decodeAppsCursor(options.cursor);
      if (!cursorPayload) {
        throw new VibeEasyError("request.validation_failed");
      }
      if (cursorPayload.w !== workspaceId) {
        throw new VibeEasyError("request.validation_failed");
      }
      if ((cursorPayload.q ?? undefined) !== normalizedQuery) {
        throw new VibeEasyError("request.validation_failed");
      }
    }

    const conditions: SQL[] = [eq(schema.apps.workspaceId, workspaceId)];

    if (!options?.includeArchived) {
      conditions.push(isNull(schema.apps.archivedAt));
    }

    if (normalizedQuery) {
      const escaped = escapeLikePattern(normalizedQuery);
      const pattern = `%${escaped}%`;
      conditions.push(
        sql`(${schema.apps.name} ILIKE ${pattern} ESCAPE '\\' OR ${schema.apps.slug} ILIKE ${pattern} ESCAPE '\\')`,
      );
    }

    if (cursorPayload) {
      const cursorDate = new Date(cursorPayload.t);
      const cursorId = cursorPayload.id;
      const seekCondition = or(
        lt(schema.apps.lastActivityAt, cursorDate),
        and(
          eq(schema.apps.lastActivityAt, cursorDate),
          lt(schema.apps.id, cursorId),
        ),
      );
      if (seekCondition) {
        conditions.push(seekCondition);
      }
    }

    const rows = await this.db
      .select()
      .from(schema.apps)
      .where(and(...conditions))
      .orderBy(desc(schema.apps.lastActivityAt), desc(schema.apps.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    let nextCursor: string | null = null;
    if (hasMore && pageRows.length > 0) {
      const last = pageRows[pageRows.length - 1];
      if (last) {
        nextCursor = encodeAppsCursor({
          v: 1,
          w: workspaceId,
          t: last.lastActivityAt.getTime(),
          id: last.id,
          ...(normalizedQuery ? { q: normalizedQuery } : {}),
        });
      }
    }

    return {
      apps: pageRows.map(publicApp),
      has_more: hasMore,
      next_cursor: nextCursor,
    };
  }

  async list(actor: Actor, options?: ListAppsOptions): Promise<AppsListResult> {
    return this.queryApps(actor, options);
  }

  async search(
    actor: Actor,
    options: SearchAppsOptions,
  ): Promise<AppsListResult> {
    return this.queryApps(actor, options);
  }

  async touchActivity(appId: string, timestamp?: Date): Promise<void> {
    await this.db
      .update(schema.apps)
      .set({ lastActivityAt: timestamp ?? new Date() })
      .where(eq(schema.apps.id, appId));
  }
}
