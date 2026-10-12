import { DEFAULT_QUOTA_POLICY, type ProjectQuota } from "@vibeeasy/config";
import {
  DEFAULT_PROJECT_TEMPLATE_KEY,
  decodeProjectsCursor,
  encodeProjectsCursor,
  escapeLikePattern,
  formatProjectId,
  newUuidV7,
  type ProjectCreationCatalog,
  ProjectCreationCatalogSchema,
  ProjectCreationTemplateKeySchema,
  ProjectDescriptionSchema,
  type ProjectId,
  type ProjectInternalId,
  type ProjectResource,
  type ProjectsCursorPayload,
  type ProjectsListResult,
  parseProjectId as protocolParseProjectId,
  type WorkspaceInternalId,
} from "@vibeeasy/contracts";
import { resolveUserWorkspace, schema } from "@vibeeasy/db";
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";
import { PROJECT_CREATION_PRESENTATION } from "./creation-catalog.js";
import {
  type ProjectPolicyDatabase,
  type ResolveProjectEntitlements,
  requireProjectInclusion,
  resolveIncludedBetaEntitlements,
} from "./entitlements.js";
import { normalizeProjectName } from "./name.js";
import { templateSource } from "./templates/registry.js";

export type Actor = Principal;

// Shared admission command for dashboard and authorized MCP creation.
export type CreateProjectCommand = {
  name: string;
  description?: string;
  template?: string;
  idempotency_key?: string;
  database_enabled?: boolean;
};

/** Authoritative internal authorized project context; never exposed directly as a public wire DTO. */
export interface AuthorizedProject {
  readonly id: ProjectInternalId;
  readonly publicId: ProjectId;
  readonly workspaceId: WorkspaceInternalId;
  readonly name: string;
  readonly slug: string;
  readonly databaseEnabled: boolean;
  readonly developmentState: "not_started" | "started" | null;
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
    description: row.description,
    slug: row.slug,
    database_enabled: row.databaseEnabled,
    checkpoint_available: row.currentDevelopmentCheckpointId !== null,
    development_state: row.developmentState ?? "unknown",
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

function parseProjectId(value: string): ProjectInternalId {
  try {
    return protocolParseProjectId(value);
  } catch {
    throw new VibeEasyError("request.invalid_id");
  }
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
    private readonly db: ProjectPolicyDatabase,
    private readonly quotaPolicy: Readonly<ProjectQuota> = DEFAULT_QUOTA_POLICY.projects,
    private readonly resolveEntitlements: ResolveProjectEntitlements = resolveIncludedBetaEntitlements,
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

  async creationCatalog(actor: Actor): Promise<ProjectCreationCatalog> {
    const workspace = await resolveUserWorkspace(this.db, actor.userId);
    if (!workspace) throw new VibeEasyError("workspace.not_found");
    const entitlements = await this.resolveEntitlements(
      this.db,
      workspace.id as WorkspaceInternalId,
    );
    const keys = ProjectCreationTemplateKeySchema.options;
    const rows = await this.db
      .select({
        key: schema.projectTemplates.key,
        versionId: schema.projectTemplateVersions.id,
        sourceRef: schema.projectTemplateVersions.sourceRef,
        databaseDefault: schema.projectTemplateVersions.databaseEnabled,
        databaseRequired: schema.projectTemplateVersions.databaseRequired,
        accountsEnabled: schema.projectTemplateVersions.accountsEnabled,
      })
      .from(schema.projectTemplates)
      .innerJoin(
        schema.projectTemplateVersions,
        and(
          eq(
            schema.projectTemplates.activeVersionId,
            schema.projectTemplateVersions.id,
          ),
          eq(
            schema.projectTemplates.key,
            schema.projectTemplateVersions.templateKey,
          ),
        ),
      )
      .where(
        and(
          eq(schema.projectTemplates.createEnabled, true),
          inArray(schema.projectTemplates.key, keys),
        ),
      )
      .limit(keys.length);
    return ProjectCreationCatalogSchema.parse({
      templates: keys.flatMap((key) => {
        const row = rows.find((entry) => entry.key === key);
        if (!row) return [];
        const inclusion = entitlements.starters[key] ?? "unknown";
        const requiredRights = [
          ...(row.databaseRequired ? [entitlements.database] : []),
          ...(row.accountsEnabled ? [entitlements.accounts] : []),
        ];
        const reason =
          inclusion === "not_included"
            ? "not_included"
            : inclusion !== "included"
              ? "policy_unknown"
              : requiredRights.includes("unknown")
                ? "required_capability_unknown"
                : requiredRights.includes("not_included")
                  ? "required_capability_not_included"
                  : null;
        templateSource(row.versionId, row.sourceRef);
        return [
          {
            key,
            ...PROJECT_CREATION_PRESENTATION[key],
            inclusion,
            availability: { available: reason === null, reason },
            database: {
              supported: true,
              inclusion: entitlements.database,
              available: entitlements.database === "included",
              required: row.databaseRequired,
              default_enabled:
                row.databaseDefault && entitlements.database === "included",
            },
            accounts: {
              supported: row.accountsEnabled,
              inclusion: entitlements.accounts,
              available:
                row.accountsEnabled && entitlements.accounts === "included",
              required: row.accountsEnabled,
              default_enabled: row.accountsEnabled,
              public_signup_default: row.accountsEnabled ? "open" : null,
            },
          },
        ];
      }),
    });
  }

  async create(
    actor: Actor,
    input: CreateProjectCommand,
  ): Promise<ProjectResource> {
    const { name, slug } = normalizeProjectName(input.name);
    const parsedDescription = ProjectDescriptionSchema.optional().safeParse(
      input.description,
    );
    if (!parsedDescription.success)
      throw new VibeEasyError("request.validation_failed");
    const description = parsedDescription.data?.trim()
      ? parsedDescription.data
      : null;
    const key = input.idempotency_key;
    if (key !== undefined && (key.length === 0 || key.length > 255)) {
      throw new VibeEasyError("request.validation_failed");
    }

    const templateKey = input.template ?? DEFAULT_PROJECT_TEMPLATE_KEY;
    if (
      input.database_enabled !== undefined &&
      typeof input.database_enabled !== "boolean"
    )
      throw new VibeEasyError("request.validation_failed");
    const intent = await this.claimProjectIntent({
      actorId: actor.userId,
      name,
      slug,
      templateKey,
      databaseSelection: input.database_enabled,
      description,
      key,
    });

    const { projectId } = intent;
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
    actorId,
    name,
    slug,
    templateKey,
    databaseSelection,
    description,
    key,
  }: {
    actorId: string;
    name: string;
    slug: string;
    templateKey: string;
    databaseSelection: boolean | undefined;
    description: string | null;
    key: string | undefined;
  }): Promise<{ projectId: string }> {
    try {
      return await this.db.transaction(
        async (tx) => {
          const resolvedWorkspace = await resolveUserWorkspace(tx, actorId);
          if (!resolvedWorkspace)
            throw new VibeEasyError("workspace.not_found");
          const workspaceId = resolvedWorkspace.id;
          const requestHash = await fingerprint({
            workspaceId,
            name,
            templateKey,
            databaseEnabled: databaseSelection,
            ...(description !== null ? { description } : {}),
          });
          const scope = key
            ? and(
                eq(schema.idempotencyKeys.workspaceId, workspaceId),
                eq(schema.idempotencyKeys.actorId, actorId),
                eq(schema.idempotencyKeys.operation, "projects.create"),
                eq(schema.idempotencyKeys.key, key),
              )
            : undefined;

          // Serialize admission before reading capacity. NO KEY UPDATE also permits
          // foreign-key checks on this ownership row by unrelated operations.
          const [workspace] = await tx
            .select({ id: schema.workspaces.id })
            .from(schema.workspaces)
            .where(eq(schema.workspaces.id, workspaceId))
            .for("no key update");
          if (!workspace) throw new VibeEasyError("workspace.not_found");
          const [member] = await tx
            .select({ userId: schema.workspaceMembers.userId })
            .from(schema.workspaceMembers)
            .where(
              and(
                eq(schema.workspaceMembers.workspaceId, workspaceId),
                eq(schema.workspaceMembers.userId, actorId),
              ),
            )
            .for("share");
          if (!member) throw new VibeEasyError("workspace.not_found");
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
                  .select({ id: schema.projects.id })
                  .from(schema.projects)
                  .where(eq(schema.projects.id, projectId))
                  .limit(1);
                if (!selected) throw new Error("Idempotency Project missing");
                return { projectId };
              }
            }
          }

          // Recover natural intent before capacity admission, including at/above cap.
          const [priorProject] = await tx
            .select({
              id: schema.projects.id,
              name: schema.projects.name,
              description: schema.projects.description,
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
          if (
            priorProject &&
            (priorProject.archivedAt !== null ||
              priorProject.name !== name ||
              priorProject.description !== description)
          )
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
                  sourceRef: schema.projectTemplateVersions.sourceRef,
                  databaseEnabled:
                    schema.projectTemplateVersions.databaseEnabled,
                  accountsEnabled:
                    schema.projectTemplateVersions.accountsEnabled,
                  databaseRequired:
                    schema.projectTemplateVersions.databaseRequired,
                })
                .from(schema.projectTemplates)
                .innerJoin(
                  schema.projectTemplateVersions,
                  eq(
                    schema.projectTemplates.activeVersionId,
                    schema.projectTemplateVersions.id,
                  ),
                )
                .where(
                  and(
                    eq(schema.projectTemplates.key, templateKey),
                    eq(schema.projectTemplates.createEnabled, true),
                  ),
                )
                .limit(1)
                .for("share");
          if (priorProject && selectedVersion?.templateKey !== templateKey)
            throw new VibeEasyError("project.slug_conflict");
          if (!selectedVersion || selectedVersion.templateKey !== templateKey)
            throw new VibeEasyError("request.validation_failed");
          if (databaseSelection === false && selectedVersion.databaseRequired)
            throw new VibeEasyError("request.validation_failed");
          const databaseEnabled =
            databaseSelection ?? selectedVersion.databaseEnabled;
          if (!priorProject) {
            const entitlements = await this.resolveEntitlements(
              tx,
              workspaceId as WorkspaceInternalId,
            );
            requireProjectInclusion(entitlements.starters[templateKey]);
            if (databaseEnabled) requireProjectInclusion(entitlements.database);
            if (selectedVersion.accountsEnabled)
              requireProjectInclusion(entitlements.accounts);
            templateSource(selectedVersion.id, selectedVersion.sourceRef);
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
                  description,
                  slug,
                  templateVersionId: selectedVersion.id,
                  databaseEnabled,
                  accountsEnabled: selectedVersion.accountsEnabled,
                  sourceContinuityBootstrap: true,
                  databaseEnabledAt: databaseEnabled ? new Date() : null,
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
            if (
              existing.archivedAt !== null ||
              existing.name !== name ||
              existing.description !== description
            ) {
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
      databaseEnabled: project.databaseEnabled,
      developmentState: project.developmentState,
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
      databaseEnabled: project.databaseEnabled,
      developmentState: project.developmentState,
    };
  }

  /** Called only at developer admission, with the freshly authorized Project. */
  async markDevelopmentStarted(
    actor: Actor,
    project: AuthorizedProject,
  ): Promise<void> {
    if (project.developmentState === "started") return;
    const [updated] = await this.db
      .update(schema.projects)
      .set({ developmentState: "started" })
      .where(
        and(
          eq(schema.projects.id, project.id),
          sql`${schema.projects.developmentState} is distinct from 'started'`,
          isNull(schema.projects.archivedAt),
          sql`exists (select 1 from ${schema.workspaceMembers} where
          ${schema.workspaceMembers.workspaceId} = ${schema.projects.workspaceId}
          and ${schema.workspaceMembers.userId} = ${actor.userId})`,
        ),
      )
      .returning({ id: schema.projects.id });
    // A competing admission may already have advanced it. Recheck authorization
    // and archive state when no transition was admitted, before runtime effects.
    if (!updated)
      await this.getAuthorizedActiveProject(actor, project.publicId);
  }

  async enableDatabase(
    actor: Actor,
    publicId: string | ProjectId,
  ): Promise<ProjectResource> {
    const project = await this.getAuthorizedActiveProject(actor, publicId);
    return this.db.transaction(async (tx) => {
      // Use the same Workspace lock order as creation and future policy writers.
      const [workspace] = await tx
        .select({ id: schema.workspaces.id })
        .from(schema.workspaces)
        .where(eq(schema.workspaces.id, project.workspaceId))
        .for("no key update");
      if (!workspace) throw new VibeEasyError("workspace.not_found");
      const [member] = await tx
        .select({ userId: schema.workspaceMembers.userId })
        .from(schema.workspaceMembers)
        .where(
          and(
            eq(schema.workspaceMembers.workspaceId, project.workspaceId),
            eq(schema.workspaceMembers.userId, actor.userId),
          ),
        )
        .for("share");
      if (!member) throw new VibeEasyError("workspace.not_found");
      const [current] = await tx
        .select()
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, project.id),
            eq(schema.projects.workspaceId, project.workspaceId),
          ),
        )
        .for("no key update");
      if (!current) throw new VibeEasyError("project.not_found");
      if (current.archivedAt) throw new VibeEasyError("project.archived");
      // A retry observes an existing grant, even if new grants are now blocked.
      if (current.databaseEnabled) return publicProject(current);
      const entitlements = await this.resolveEntitlements(
        tx,
        project.workspaceId,
      );
      requireProjectInclusion(entitlements.database);
      const now = new Date();
      const [updated] = await tx
        .update(schema.projects)
        .set({
          databaseEnabled: true,
          databaseEnabledAt: sql`coalesce(${schema.projects.databaseEnabledAt}, ${now})`,
          updatedAt: now,
          lastActivityAt: now,
        })
        .where(eq(schema.projects.id, project.id))
        .returning();
      if (!updated) throw new Error("Locked Project disappeared");
      return publicProject(updated);
    });
  }

  async rename(
    actor: Actor,
    publicId: string | ProjectId,
    input: { name: string },
  ): Promise<ProjectResource> {
    const projectId = parseProjectId(publicId);
    const { name, slug } = normalizeProjectName(input.name);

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
