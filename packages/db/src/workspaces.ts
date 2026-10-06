import { newUuidV7 } from "@vibeeasy/contracts";
import { asc, eq } from "drizzle-orm";
import type { Database } from "./client.js";
import { VibeEasyDbError } from "./errors.js";
import * as schema from "./schema/index.js";

export interface WorkspaceRecord {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type UserPrincipalLike =
  | string
  | { readonly id: string }
  | { readonly userId: string };

function extractUserId(user: UserPrincipalLike): string {
  const userId =
    typeof user === "string"
      ? user.trim()
      : typeof user === "object" && user !== null
        ? "userId" in user && typeof user.userId === "string"
          ? user.userId.trim()
          : "id" in user && typeof user.id === "string"
            ? user.id.trim()
            : ""
        : "";

  if (!userId) {
    throw new VibeEasyDbError("request.validation_failed", {
      message: "Valid user ID is required to resolve or ensure a workspace",
    });
  }
  return userId;
}

/**
 * Resolves the default workspace for a user by querying workspace_members.
 * Returns the earliest workspace where the user is an owner/member, or null if none.
 */
export async function resolveUserWorkspace(
  db: Pick<Database, "select">,
  user: UserPrincipalLike,
): Promise<WorkspaceRecord | null> {
  const userId = extractUserId(user);

  const [row] = await db
    .select({
      id: schema.workspaces.id,
      name: schema.workspaces.name,
      slug: schema.workspaces.slug,
      createdAt: schema.workspaces.createdAt,
      updatedAt: schema.workspaces.updatedAt,
    })
    .from(schema.workspaceMembers)
    .innerJoin(
      schema.workspaces,
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
    )
    .where(eq(schema.workspaceMembers.userId, userId))
    .orderBy(asc(schema.workspaceMembers.createdAt))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Resolves the workspace for a user or throws workspace.not_found.
 */
export async function requireUserWorkspace(
  db: Database,
  user: UserPrincipalLike,
): Promise<WorkspaceRecord> {
  const workspace = await resolveUserWorkspace(db, user);
  if (!workspace) {
    throw new VibeEasyDbError("workspace.not_found");
  }
  return workspace;
}

/**
 * Ensures the user has a workspace, creating one transactionally with owner membership if needed.
 * If the user already has a workspace, returns it idempotently.
 * Concurrency is safely handled using conflict resolution on the unique workspace slug.
 */
export async function ensureUserWorkspace(
  db: Database,
  user: UserPrincipalLike,
  options?: { name?: string },
): Promise<WorkspaceRecord> {
  const userId = extractUserId(user);

  // Quick check if the user already has a workspace
  const existing = await resolveUserWorkspace(db, userId);
  if (existing) {
    return existing;
  }

  const workspaceName = options?.name?.trim() || "Workspace";
  const slug = `workspace-${userId}`;
  const workspaceId = newUuidV7();

  return await db.transaction(async (tx) => {
    // 1. Re-check inside transaction
    const [current] = await tx
      .select({
        id: schema.workspaces.id,
        name: schema.workspaces.name,
        slug: schema.workspaces.slug,
        createdAt: schema.workspaces.createdAt,
        updatedAt: schema.workspaces.updatedAt,
      })
      .from(schema.workspaceMembers)
      .innerJoin(
        schema.workspaces,
        eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      )
      .where(eq(schema.workspaceMembers.userId, userId))
      .orderBy(asc(schema.workspaceMembers.createdAt))
      .limit(1);

    if (current) {
      return {
        id: current.id,
        name: current.name,
        slug: current.slug,
        createdAt: current.createdAt,
        updatedAt: current.updatedAt,
      };
    }

    // 2. Insert with ON CONFLICT DO NOTHING on unique slug
    const [insertedWorkspace] = await tx
      .insert(schema.workspaces)
      .values({
        id: workspaceId,
        name: workspaceName,
        slug,
      })
      .onConflictDoNothing({ target: schema.workspaces.slug })
      .returning();

    let targetWorkspace: {
      id: string;
      name: string;
      slug: string;
      createdAt: Date;
      updatedAt: Date;
    };

    if (insertedWorkspace) {
      targetWorkspace = insertedWorkspace;
    } else {
      const [existingSlug] = await tx
        .select()
        .from(schema.workspaces)
        .where(eq(schema.workspaces.slug, slug))
        .limit(1);

      if (!existingSlug) {
        throw new VibeEasyDbError("internal.unexpected", {
          message: "Failed to resolve conflicting workspace by slug",
        });
      }
      targetWorkspace = existingSlug;
    }

    // 3. Ensure owner membership is present
    await tx
      .insert(schema.workspaceMembers)
      .values({
        workspaceId: targetWorkspace.id,
        userId,
        role: "owner",
      })
      .onConflictDoNothing();

    return {
      id: targetWorkspace.id,
      name: targetWorkspace.name,
      slug: targetWorkspace.slug,
      createdAt: targetWorkspace.createdAt,
      updatedAt: targetWorkspace.updatedAt,
    };
  });
}
