import { DEFAULT_QUOTA_POLICY, type ProjectQuota } from "@vibeeasy/config";
import {
  DEFAULT_PROJECT_TEMPLATE_KEY,
  decodeProjectsCursor,
  encodeProjectsCursor,
  escapeLikePattern,
  formatProjectId,
  newUuidV7,
  type ProjectId,
  type ProjectInternalId,
  type ProjectResource,
  type ProjectsCursorPayload,
  type ProjectsListResult,
  parseProjectId as protocolParseProjectId,
  parseWorkspaceId as protocolParseWorkspaceId,
  type WorkspaceInternalId,
} from "@vibeeasy/contracts";
import { type Database, resolveUserWorkspace, schema } from "@vibeeasy/db";
import { and, desc, eq, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import type { ManagedRepository } from "../github/client.js";
import type { Principal } from "../principal.js";

export type Actor = Principal;

export interface RepositoryProvisioner {
  ensureRepository(
    projectId: string,
    name: string,
    sourceRepository: string,
  ): Promise<ManagedRepository>;
}

/** Authoritative internal authorized project context; never exposed directly as a public wire DTO. */
export interface AuthorizedProject {
  readonly id: ProjectInternalId;
  readonly publicId: ProjectId;
  readonly workspaceId: WorkspaceInternalId;
  readonly name: string;
  readonly slug: string;
}

export type { ProjectResource };

export interface ListProjectsOptions {
  cursor?: string;
  limit?: number;
  includeArchived?: boolean;
}

export interface SearchProjectsOptions {
  query: string;
  cursor?: string;
  limit?: number;
  includeArchived?: boolean;
}

function publicProject(
  row: typeof schema.projects.$inferSelect,
): ProjectResource {
  return {
    id: formatProjectId(row.id),
    object: "project",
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

function parseProjectId(value: string): ProjectInternalId {
  try {
    return protocolParseProjectId(value);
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

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  if (
    "cause" in error &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "code" in error.cause &&
    error.cause.code === "23505"
  ) {
    return true;
  }
  return false;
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

function pendingProjectId(value: unknown): string {
  if (
    typeof value !== "object" ||
    value === null ||
    !("projectId" in value) ||
    typeof value.projectId !== "string"
  )
    throw new Error("Idempotency record has no project ID");
  return value.projectId;
}

export class ProjectsService {
  constructor(
    private readonly db: Database,
    private readonly github: RepositoryProvisioner,
    private readonly quotaPolicy: Readonly<ProjectQuota> = DEFAULT_QUOTA_POLICY.projects,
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
    input: {
      name: string;
      template?: string;
      workspace_id?: string;
      idempotency_key?: string;
    },
  ): Promise<ProjectResource> {
    const { name, slug } = normalizeName(input.name);

    let workspaceId: string;
    if (input.workspace_id) {
      workspaceId = parseWorkspaceId(input.workspace_id);
      await this.requireMember(workspaceId, actor);
    } else {
      const workspace = await resolveUserWorkspace(this.db, actor.userId);
      if (!workspace) throw new VibeEasyError("workspace.not_found");
      workspaceId = workspace.id;
    }

    const key = input.idempotency_key;
    if (key !== undefined && (key.length === 0 || key.length > 255)) {
      throw new VibeEasyError("request.validation_failed");
    }

    const templateKey = input.template ?? DEFAULT_PROJECT_TEMPLATE_KEY;
    const requestHash = await fingerprint({ workspaceId, name, templateKey });
    const scope = key
      ? and(
          eq(schema.idempotencyKeys.workspaceId, workspaceId),
          eq(schema.idempotencyKeys.actorId, actor.userId),
          eq(schema.idempotencyKeys.operation, "projects.create"),
          eq(schema.idempotencyKeys.key, key),
        )
      : undefined;

    const intent = await this.claimProjectIntent({
      workspaceId,
      actorId: actor.userId,
      name,
      slug,
      templateKey,
      key,
      requestHash,
      scope,
    });

    const { projectId, sourceRepository } = intent;
    const repository = await this.github.ensureRepository(
      projectId,
      name,
      sourceRepository,
    );
    await this.db.transaction(async (tx) => {
      await tx
        .insert(schema.repositories)
        .values({
          id: newUuidV7(),
          projectId,
          fullName: repository.fullName,
          providerRepositoryNumber: repository.id,
        })
        .onConflictDoNothing({ target: schema.repositories.projectId });
      const [stored] = await tx
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, projectId))
        .limit(1);
      if (!stored || stored.fullName !== repository.fullName)
        throw new Error("Project repository identity conflict");
      if (key && scope) {
        await tx
          .update(schema.idempotencyKeys)
          .set({ statusCode: 201 })
          .where(scope);
      }
    });

    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new Error("Created project disappeared");
    return publicProject(project);
  }

  /** Owns identity recovery and capacity admission in one durable critical section. */
  private async claimProjectIntent({
    workspaceId,
    actorId,
    name,
    slug,
    templateKey,
    key,
    requestHash,
    scope,
  }: {
    workspaceId: string;
    actorId: string;
    name: string;
    slug: string;
    templateKey: string;
    key: string | undefined;
    requestHash: string;
    scope: SQL | undefined;
  }): Promise<{ projectId: string; sourceRepository: string }> {
    try {
      return await this.db.transaction(
        async (tx) => {
          // Serialize admission before reading capacity. NO KEY UPDATE also permits
          // foreign-key checks on this ownership row by unrelated operations.
          const [workspace] = await tx
            .select({ id: schema.workspaces.id })
            .from(schema.workspaces)
            .where(eq(schema.workspaces.id, workspaceId))
            .for("no key update");
          if (!workspace) throw new VibeEasyError("workspace.not_found");
          if (key && scope) {
            const [prior] = await tx
              .select()
              .from(schema.idempotencyKeys)
              .where(scope)
              .limit(1);

            if (prior) {
              if (prior.expiresAt <= new Date()) {
                // Reclaim expired idempotency key
                await tx
                  .delete(schema.idempotencyKeys)
                  .where(eq(schema.idempotencyKeys.id, prior.id));
              } else {
                if (prior.requestHash !== requestHash) {
                  throw new VibeEasyError("request.idempotency_conflict");
                }
                const projectId = pendingProjectId(prior.responseJson);
                const [selected] = await tx
                  .select({
                    sourceRepository:
                      schema.projectTemplateVersions.sourceRepository,
                  })
                  .from(schema.projects)
                  .innerJoin(
                    schema.projectTemplateVersions,
                    eq(
                      schema.projects.templateVersionId,
                      schema.projectTemplateVersions.id,
                    ),
                  )
                  .where(eq(schema.projects.id, projectId))
                  .limit(1);
                if (!selected)
                  throw new Error("Idempotency project template missing");
                return {
                  projectId,
                  sourceRepository: selected.sourceRepository,
                };
              }
            }
          }

          // Recover natural intent before capacity admission, including at/above cap.
          const [priorProject] = await tx
            .select({
              id: schema.projects.id,
              archivedAt: schema.projects.archivedAt,
              templateVersionId: schema.projects.templateVersionId,
            })
            .from(schema.projects)
            .where(
              and(
                eq(schema.projects.workspaceId, workspaceId),
                eq(schema.projects.slug, slug),
              ),
            )
            .limit(1);
          if (priorProject?.archivedAt)
            throw new VibeEasyError("project.slug_conflict");
          const [selectedVersion] = priorProject
            ? await tx
                .select()
                .from(schema.projectTemplateVersions)
                .where(
                  eq(
                    schema.projectTemplateVersions.id,
                    priorProject.templateVersionId,
                  ),
                )
                .limit(1)
            : await tx
                .select({
                  id: schema.projectTemplateVersions.id,
                  templateKey: schema.projectTemplateVersions.templateKey,
                  sourceRepository:
                    schema.projectTemplateVersions.sourceRepository,
                })
                .from(schema.projectTemplates)
                .innerJoin(
                  schema.projectTemplateVersions,
                  eq(
                    schema.projectTemplates.activeVersionId,
                    schema.projectTemplateVersions.id,
                  ),
                )
                .where(eq(schema.projectTemplates.key, templateKey))
                .limit(1);
          if (!selectedVersion || selectedVersion.templateKey !== templateKey)
            throw new VibeEasyError("request.validation_failed");
          if (!priorProject) {
            // All durable intents count: archive and provisioning failure do not free capacity.
            const [usage] = await tx
              .select({ count: sql<number>`count(*)::int` })
              .from(schema.projects)
              .where(eq(schema.projects.workspaceId, workspaceId));
            if (!usage)
              throw new Error("Project capacity query returned no result");
            if (usage.count >= this.quotaPolicy.maxProjectsPerWorkspace) {
              throw new VibeEasyError("project.quota_exceeded", {
                details: { limit: this.quotaPolicy.maxProjectsPerWorkspace },
              });
            }
          }

          // Keep unique(workspace_id, slug) as the identity constraint, including rename races.
          const proposedId = newUuidV7();
          const [inserted] = priorProject
            ? [priorProject]
            : await tx
                .insert(schema.projects)
                .values({
                  id: proposedId,
                  workspaceId,
                  name,
                  slug,
                  templateVersionId: selectedVersion.id,
                })
                .onConflictDoNothing({
                  target: [schema.projects.workspaceId, schema.projects.slug],
                })
                .returning({ id: schema.projects.id });

          let resolvedProjectId: string;
          if (inserted) {
            resolvedProjectId = inserted.id;
          } else {
            const [existing] = await tx
              .select()
              .from(schema.projects)
              .where(
                and(
                  eq(schema.projects.workspaceId, workspaceId),
                  eq(schema.projects.slug, slug),
                ),
              )
              .limit(1);

            if (!existing) {
              throw new Error("Project conflict resolution failed");
            }
            if (existing.archivedAt !== null) {
              throw new VibeEasyError("project.slug_conflict");
            }
            if (existing.templateVersionId !== selectedVersion.id)
              throw new VibeEasyError("project.slug_conflict");
            resolvedProjectId = existing.id;
          }

          if (key && scope) {
            await tx
              .insert(schema.idempotencyKeys)
              .values({
                id: newUuidV7(),
                workspaceId,
                actorId,
                operation: "projects.create",
                key,
                requestHash,
                responseJson: { projectId: resolvedProjectId },
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
              })
              .onConflictDoNothing();
          }

          return {
            projectId: resolvedProjectId,
            sourceRepository: selectedVersion.sourceRepository,
          };
        },
        { isolationLevel: "read committed" },
      );
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      if (isUniqueViolation(error)) {
        throw new VibeEasyError("project.slug_conflict");
      }
      throw error;
    }
  }

  async getAuthorizedProject(
    actor: Actor,
    publicId: string | ProjectId,
  ): Promise<AuthorizedProject> {
    const projectId = parseProjectId(publicId);
    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new VibeEasyError("project.not_found");
    await this.requireMember(project.workspaceId, actor);
    return {
      id: project.id as ProjectInternalId,
      publicId: formatProjectId(project.id),
      workspaceId: project.workspaceId as WorkspaceInternalId,
      name: project.name,
      slug: project.slug,
    };
  }

  async getAuthorizedActiveProject(
    actor: Actor,
    publicId: string | ProjectId,
  ): Promise<AuthorizedProject> {
    const projectId = parseProjectId(publicId);
    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new VibeEasyError("project.not_found");
    await this.requireMember(project.workspaceId, actor);
    if (project.archivedAt !== null) {
      throw new VibeEasyError("project.archived");
    }
    return {
      id: project.id as ProjectInternalId,
      publicId: formatProjectId(project.id),
      workspaceId: project.workspaceId as WorkspaceInternalId,
      name: project.name,
      slug: project.slug,
    };
  }

  async rename(
    actor: Actor,
    publicId: string | ProjectId,
    input: { name: string },
  ): Promise<ProjectResource> {
    const projectId = parseProjectId(publicId);
    const { name, slug } = normalizeName(input.name);

    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new VibeEasyError("project.not_found");
    await this.requireMember(project.workspaceId, actor);

    if (project.archivedAt !== null) {
      throw new VibeEasyError("project.archived");
    }

    if (project.name === name && project.slug === slug) {
      return publicProject(project);
    }

    try {
      const now = new Date();
      const [updated] = await this.db
        .update(schema.projects)
        .set({
          name,
          slug,
          updatedAt: now,
          lastActivityAt: now,
        })
        .where(
          and(
            eq(schema.projects.id, projectId),
            isNull(schema.projects.archivedAt),
          ),
        )
        .returning();

      if (!updated) {
        const [current] = await this.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
          .limit(1);
        if (!current) throw new VibeEasyError("project.not_found");
        if (current.archivedAt !== null) {
          throw new VibeEasyError("project.archived");
        }
        return publicProject(current);
      }

      return publicProject(updated);
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      if (isUniqueViolation(error)) {
        throw new VibeEasyError("project.slug_conflict");
      }
      throw error;
    }
  }

  async archive(
    actor: Actor,
    publicId: string | ProjectId,
  ): Promise<ProjectResource> {
    const projectId = parseProjectId(publicId);
    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new VibeEasyError("project.not_found");
    await this.requireMember(project.workspaceId, actor);

    const now = new Date();
    const [updated] = await this.db
      .update(schema.projects)
      .set({
        archivedAt: now,
        updatedAt: now,
        lastActivityAt: now,
      })
      .where(
        and(
          eq(schema.projects.id, projectId),
          isNull(schema.projects.archivedAt),
        ),
      )
      .returning();

    if (updated) {
      return publicProject(updated);
    }

    const [current] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!current) throw new VibeEasyError("project.not_found");
    return publicProject(current);
  }

  async reopen(
    actor: Actor,
    publicId: string | ProjectId,
  ): Promise<ProjectResource> {
    const projectId = parseProjectId(publicId);
    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new VibeEasyError("project.not_found");
    await this.requireMember(project.workspaceId, actor);

    const now = new Date();
    const [updated] = await this.db
      .update(schema.projects)
      .set({
        archivedAt: null,
        updatedAt: now,
        lastActivityAt: now,
      })
      .where(
        and(
          eq(schema.projects.id, projectId),
          sql`${schema.projects.archivedAt} IS NOT NULL`,
        ),
      )
      .returning();

    if (updated) {
      return publicProject(updated);
    }

    const [current] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!current) throw new VibeEasyError("project.not_found");
    return publicProject(current);
  }

  async get(
    actor: Actor,
    publicId: string | ProjectId,
  ): Promise<ProjectResource> {
    const projectId = parseProjectId(publicId);
    const [project] = await this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new VibeEasyError("project.not_found");
    await this.requireMember(project.workspaceId, actor);
    return publicProject(project);
  }

  private async queryProjects(
    actor: Actor,
    options?: {
      query?: string;
      cursor?: string;
      limit?: number;
      includeArchived?: boolean;
    },
  ): Promise<ProjectsListResult> {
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

    let cursorPayload: ProjectsCursorPayload | null = null;
    if (options?.cursor !== undefined) {
      cursorPayload = decodeProjectsCursor(options.cursor);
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

    const conditions: SQL[] = [eq(schema.projects.workspaceId, workspaceId)];

    if (!options?.includeArchived) {
      conditions.push(isNull(schema.projects.archivedAt));
    }

    if (normalizedQuery) {
      const escaped = escapeLikePattern(normalizedQuery);
      const pattern = `%${escaped}%`;
      conditions.push(
        sql`(${schema.projects.name} ILIKE ${pattern} ESCAPE '\\' OR ${schema.projects.slug} ILIKE ${pattern} ESCAPE '\\')`,
      );
    }

    if (cursorPayload) {
      const cursorDate = new Date(cursorPayload.t);
      const cursorId = cursorPayload.id;
      const seekCondition = or(
        lt(schema.projects.lastActivityAt, cursorDate),
        and(
          eq(schema.projects.lastActivityAt, cursorDate),
          lt(schema.projects.id, cursorId),
        ),
      );
      if (seekCondition) {
        conditions.push(seekCondition);
      }
    }

    const rows = await this.db
      .select()
      .from(schema.projects)
      .where(and(...conditions))
      .orderBy(desc(schema.projects.lastActivityAt), desc(schema.projects.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    let nextCursor: string | null = null;
    if (hasMore && pageRows.length > 0) {
      const last = pageRows[pageRows.length - 1];
      if (last) {
        nextCursor = encodeProjectsCursor({
          v: 1,
          w: workspaceId,
          t: last.lastActivityAt.getTime(),
          id: last.id,
          ...(normalizedQuery ? { q: normalizedQuery } : {}),
        });
      }
    }

    return {
      projects: pageRows.map(publicProject),
      has_more: hasMore,
      next_cursor: nextCursor,
    };
  }

  async list(
    actor: Actor,
    options?: ListProjectsOptions,
  ): Promise<ProjectsListResult> {
    return this.queryProjects(actor, options);
  }

  async search(
    actor: Actor,
    options: SearchProjectsOptions,
  ): Promise<ProjectsListResult> {
    return this.queryProjects(actor, options);
  }

  async touchActivity(projectId: string, timestamp?: Date): Promise<void> {
    await this.db
      .update(schema.projects)
      .set({ lastActivityAt: timestamp ?? new Date() })
      .where(eq(schema.projects.id, projectId));
  }
}
