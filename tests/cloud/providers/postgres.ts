import { count, eq } from "drizzle-orm";
import { encodeId, newUuidV7 } from "../../../packages/contracts/src/index.js";
import {
  type ConnectedDatabaseHandle,
  createConnectedDatabase,
  resolveUserWorkspace,
  schema,
} from "../../../packages/db/src/index.js";
import type { CloudTestConfig } from "../config.js";

export class PostgresFixture {
  private handle?: ConnectedDatabaseHandle;
  private handlePromise?: Promise<ConnectedDatabaseHandle>;
  private get db() {
    if (!this.handle) throw new Error("PostgreSQL fixture is not connected");
    return this.handle.db;
  }

  private async connect(): Promise<void> {
    if (!this.handlePromise)
      this.handlePromise = createConnectedDatabase(this.config.databaseUrl);
    this.handle = await this.handlePromise;
  }

  constructor(
    private readonly config: Pick<CloudTestConfig, "databaseUrl"> & {
      destructiveTestsAllowed?: boolean;
    },
    private readonly deleteSnapshotObjects?: (
      projectId: string,
      keys: string[],
    ) => Promise<void>,
    private readonly deleteSourceObjects?: (
      projectId: string,
      keys: string[],
    ) => Promise<void>,
    private readonly cleanupProduction?: (projectId: string) => Promise<void>,
  ) {}

  async personalWorkspace(email: string) {
    await this.connect();
    const user = await this.db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!user) throw new Error("FIXTURE: OAuth user was not persisted");
    const workspace = await resolveUserWorkspace(this.db, user.id);
    if (!workspace) throw new Error("FIXTURE: Personal Workspace missing");
    return {
      internalId: workspace.id,
      publicId: `wsp_${encodeId(workspace.id)}`,
    };
  }

  async createPersonalWorkspace(email: string, runId: string) {
    await this.connect();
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
    await this.connect();
    await this.db.insert(schema.betaAdmissions).values({
      id: newUuidV7(),
      email: email.trim().toLowerCase(),
      note: "Cloud acceptance test admission",
    });
  }

  /** Observation only: never marks Project activity or changes maintenance. */
  async developmentCheckpointCount(projectId: string): Promise<number> {
    await this.connect();
    const [result] = await this.db
      .select({ count: count() })
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    if (!result)
      throw new Error("PROVIDER_ASSERTION: checkpoint count missing");
    return result.count;
  }

  /** Independent durable pair observation; never repairs a product checkpoint. */
  async currentDevelopmentCheckpoint(projectId: string) {
    await this.connect();
    const project = await this.db.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
    });
    if (!project?.currentDevelopmentCheckpointId)
      throw new Error("PROVIDER_ASSERTION: Project has no current checkpoint");
    const checkpoint = await this.db.query.developmentCheckpoints.findFirst({
      where: eq(
        schema.developmentCheckpoints.id,
        project.currentDevelopmentCheckpointId,
      ),
    });
    if (!checkpoint || checkpoint.projectId !== projectId)
      throw new Error("PROVIDER_ASSERTION: checkpoint ownership mismatch");
    if (checkpoint.snapshotId === null)
      throw new Error("PROVIDER_ASSERTION: expected a DB-backed checkpoint");
    const snapshot = await this.db.query.developmentDbSnapshots.findFirst({
      where: eq(schema.developmentDbSnapshots.id, checkpoint.snapshotId),
    });
    if (!snapshot || snapshot.projectId !== projectId)
      throw new Error("PROVIDER_ASSERTION: snapshot ownership mismatch");
    if (
      checkpoint.status !== "ready" ||
      snapshot.status !== "ready" ||
      !checkpoint.sourceBackupId
    )
      throw new Error("PROVIDER_ASSERTION: checkpoint pair is not ready");
    const source = await this.db.query.developmentSourceBackups.findFirst({
      where: eq(schema.developmentSourceBackups.id, checkpoint.sourceBackupId),
    });
    if (!source || source.projectId !== projectId)
      throw new Error(
        "PROVIDER_ASSERTION: source backup ownership/readiness mismatch",
      );
    return {
      checkpoint,
      snapshot,
      source: {
        ...source,
        commitSha: source.gitCommitSha,
        objectKey: `development-source/v1/${source.providerBackupId}.tar.zst`,
      },
    };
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
    await this.connect();
    if (input.projectId) {
      const releases = await this.db.query.deployments.findMany({
        where: eq(schema.deployments.projectId, input.projectId),
        limit: 1,
      });
      if (releases.length) {
        if (!this.cleanupProduction)
          throw new Error(
            "CLEANUP: production ownership requires verified provider cleanup",
          );
        await this.cleanupProduction(input.projectId);
      }
      const snapshots = await this.db.query.developmentDbSnapshots.findMany({
        where: eq(schema.developmentDbSnapshots.projectId, input.projectId),
        limit: 1001,
      });
      if (snapshots.length > 1000)
        throw new Error("FIXTURE: owned snapshot cleanup exceeds its bound");
      if (snapshots.length) {
        if (!this.deleteSnapshotObjects)
          throw new Error("FIXTURE: snapshot cleanup capability missing");
        // Retain durable ownership when provider deletion/inspection is unknown.
        await this.deleteSnapshotObjects(input.projectId, [
          ...new Set(snapshots.map((snapshot) => snapshot.objectKey)),
        ]);
      }
      const sources = await this.db.query.developmentSourceBackups.findMany({
        where: eq(schema.developmentSourceBackups.projectId, input.projectId),
        limit: 1001,
      });
      if (sources.length > 1000)
        throw new Error("FIXTURE: owned source cleanup exceeds its bound");
      if (sources.length) {
        if (!this.deleteSourceObjects)
          throw new Error("FIXTURE: source cleanup capability missing");
        await this.deleteSourceObjects(input.projectId, [
          ...new Set(
            sources.map(
              (source) =>
                `development-source/v1/${source.providerBackupId}.tar.zst`,
            ),
          ),
        ]);
      }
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
    await this.handle?.close();
  }
}
