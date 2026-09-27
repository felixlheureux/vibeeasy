import { eq } from "drizzle-orm";
import { encodeId, newUuidV7 } from "../../../packages/contracts/src/index.js";
import { createDb, schema } from "../../../packages/db/src/index.js";
import type { CloudTestConfig } from "../config.js";

export class PostgresFixture {
  private readonly db;

  constructor(
    private readonly config: Pick<CloudTestConfig, "databaseUrl"> & {
      destructiveTestsAllowed?: boolean;
    },
  ) {
    this.db = createDb({
      HYPERDRIVE: { connectionString: config.databaseUrl },
    });
  }

  async createPersonalWorkspace(email: string, runId: string) {
    const user = await this.db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!user) throw new Error("FIXTURE: OAuth user was not persisted");

    const workspaceId = newUuidV7();
    await this.db.insert(schema.workspaces).values({
      id: workspaceId,
      name: `Cloud acceptance ${runId}`,
      slug: `${runId}-${workspaceId}`,
    });
    await this.db.insert(schema.workspaceMembers).values({
      workspaceId,
      userId: user.id,
      role: "owner",
    });
    return {
      internalId: workspaceId,
      publicId: `wsp_${encodeId(workspaceId)}`,
    };
  }

  async admitEmail(email: string): Promise<void> {
    await this.db.insert(schema.betaAdmissions).values({
      id: newUuidV7(),
      email: email.trim().toLowerCase(),
      note: "Cloud acceptance test admission",
    });
  }

  async assertPublishedTemplateSnapshot(projectId: string): Promise<void> {
    const [project] = await this.db
      .select({ templateVersionId: schema.projects.templateVersionId })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw new Error("FIXTURE: Project was not persisted");
    const [publication] = await this.db
      .select({ versionId: schema.projectTemplatePublications.versionId })
      .from(schema.projectTemplatePublications)
      .where(
        eq(
          schema.projectTemplatePublications.versionId,
          project.templateVersionId,
        ),
      )
      .limit(1);
    if (!publication) {
      throw new Error("PREFLIGHT: selected template has no published snapshot");
    }
  }

  /** Fault injection is confined to the cloud run's own Project snapshot row. */
  async withProjectSnapshotFault<T>(
    projectId: string,
    fault: "missing" | "incompatible" | "invalid_handle" | "not_found",
    action: () => Promise<T>,
  ): Promise<T> {
    if (this.config.destructiveTestsAllowed !== true) {
      throw new Error(
        "SAFETY: snapshot fault injection requires destructive tests",
      );
    }
    const rows = await this.db
      .select()
      .from(schema.projectWorkspaceSnapshots)
      .where(eq(schema.projectWorkspaceSnapshots.projectId, projectId));
    if (rows.length !== 1) {
      throw new Error(
        `FIXTURE: expected one Project snapshot, found ${rows.length}`,
      );
    }
    const snapshot = rows[0];
    if (!snapshot) throw new Error("FIXTURE: missing Project snapshot");
    if (fault === "missing") {
      await this.db
        .delete(schema.projectWorkspaceSnapshots)
        .where(eq(schema.projectWorkspaceSnapshots.id, snapshot.id));
    } else {
      await this.db
        .update(schema.projectWorkspaceSnapshots)
        .set(
          fault === "incompatible"
            ? { runtimeCompatibilityVersion: 2_147_483_647 }
            : fault === "not_found"
              ? { backupHandle: { version: 1, id: crypto.randomUUID() } }
              : { backupHandle: {} },
        )
        .where(eq(schema.projectWorkspaceSnapshots.id, snapshot.id));
    }
    try {
      return await action();
    } finally {
      await this.db
        .insert(schema.projectWorkspaceSnapshots)
        .values(snapshot)
        .onConflictDoUpdate({
          target: schema.projectWorkspaceSnapshots.id,
          set: {
            runtimeCompatibilityVersion: snapshot.runtimeCompatibilityVersion,
            backupHandle: snapshot.backupHandle,
          },
        });
    }
  }

  async cleanup(input: {
    projectId?: string | undefined;
    workspaceId?: string | undefined;
    userEmail?: string | undefined;
  }): Promise<void> {
    if (this.config.destructiveTestsAllowed !== true) {
      throw new Error(
        "SAFETY: Destructive Postgres action attempted when destructiveTestsAllowed is not true",
      );
    }
    if (input.projectId) {
      await this.db
        .delete(schema.projects)
        .where(eq(schema.projects.id, input.projectId));
    }
    if (input.workspaceId) {
      await this.db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, input.workspaceId));
    }
    if (input.userEmail) {
      await this.db
        .delete(schema.betaAdmissions)
        .where(eq(schema.betaAdmissions.email, input.userEmail));
      await this.db
        .delete(schema.user)
        .where(eq(schema.user.email, input.userEmail));
    }
  }

  async close(): Promise<void> {
    await this.db.$client.end();
  }
}
