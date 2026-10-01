import { eq } from "drizzle-orm";
import { encodeId, newUuidV7 } from "../../../packages/contracts/src/index.js";
import {
  createDb,
  resolveUserWorkspace,
  schema,
} from "../../../packages/db/src/index.js";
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

  async personalWorkspace(email: string) {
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
