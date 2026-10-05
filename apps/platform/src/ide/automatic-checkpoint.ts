import type { Database } from "@vibeeasy/db";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import type { DatabaseScope } from "../database-scope.js";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceCoordinator } from "./admitted-operations.js";
import type { DevelopmentCheckpointService } from "./development-checkpoint-service.js";

/** Trusted system caller: active Project truth is re-read after admission. */
export class AutomaticDevelopmentCheckpointService {
  constructor(
    private readonly withDatabase: DatabaseScope,
    private readonly coordinator: WorkspaceCoordinator,
    private readonly createCheckpoint: (
      db: Database,
      coordinator: WorkspaceCoordinator,
    ) => DevelopmentCheckpointService,
    private readonly backgroundActive: (projectId: string) => Promise<boolean>,
  ) {}

  async checkpoint(
    projectId: string,
    intentId: string,
  ): Promise<{ backgroundActive: boolean }> {
    return this.coordinator.withProjectLease(projectId, (lease) =>
      this.withDatabase(async (db) => {
        const [project] = await db
          .select({ archivedAt: schema.projects.archivedAt })
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
          .limit(1);
        if (!project) throw new VibeEasyError("project.not_found");
        if (project.archivedAt !== null)
          throw new VibeEasyError("project.archived");
        await this.createCheckpoint(db, {
          withProjectLease: async (id, run) => {
            if (id !== projectId) throw new VibeEasyError("project.not_found");
            return run(lease);
          },
        }).checkpoint({ projectId, intentId, reason: "automatic" });
        return { backgroundActive: await this.backgroundActive(projectId) };
      }),
    );
  }
}
