import type { Database } from "@vibeeasy/db";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import type { DatabaseScope } from "../database-scope.js";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceCoordinator } from "./admitted-operations.js";
import type { DevelopmentCheckpointService } from "./development-checkpoint-service.js";

export type AutomaticCheckpointResult =
  | { outcome: "deferred" }
  | { outcome: "retryable"; failure: Error }
  | { outcome: "checkpointed"; backgroundActive: boolean };

export interface IdleCheckpointLifecycle {
  available(projectId: string, intentId: string): Promise<boolean>;
  retireVerified(projectId: string, intentId: string): Promise<boolean>;
}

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
    private readonly retirement?: IdleCheckpointLifecycle,
  ) {}

  async checkpoint(
    projectId: string,
    intentId: string,
    retire = false,
  ): Promise<AutomaticCheckpointResult> {
    let checkpointStarted = false;
    try {
      return await this.coordinator.withProjectLease(projectId, (lease) =>
        this.withDatabase(async (db) => {
          const [project] = await db
            .select({ archivedAt: schema.projects.archivedAt })
            .from(schema.projects)
            .where(eq(schema.projects.id, projectId))
            .limit(1);
          if (!project) throw new VibeEasyError("project.not_found");
          if (project.archivedAt !== null)
            throw new VibeEasyError("project.archived");
          // Capture the active native-work veto before checkpoint quiescence can
          // close a socket or finish a request. A veto applies to this whole intent.
          const retireEligible =
            retire && (await this.retirement?.available(projectId, intentId));
          if (retire && !retireEligible)
            return { outcome: "deferred" as const };
          checkpointStarted = true;
          await this.createCheckpoint(db, {
            withProjectLease: async (id, run) => {
              if (id !== projectId)
                throw new VibeEasyError("project.not_found");
              return run(lease);
            },
          }).checkpoint({
            projectId,
            intentId,
            reason: "automatic",
            retireAfterVerified: retireEligible
              ? async () => {
                  if (!this.retirement)
                    throw new VibeEasyError("workspace.unavailable", {
                      cause: new Error("retirement_capability_missing"),
                    });
                  return this.retirement.retireVerified(projectId, intentId);
                }
              : undefined,
          });
          return {
            outcome: "checkpointed" as const,
            backgroundActive: await this.backgroundActive(projectId),
          };
        }),
      );
    } catch (failure) {
      // This callback has not entered checkpoint capture/retirement. Admission
      // and read-only database failures cannot have saved or destroyed source.
      // Owned source/lifecycle fences still require inspection, even pre-effect.
      if (
        !checkpointStarted &&
        (!(failure instanceof VibeEasyError) ||
          failure.code === "workspace.unavailable")
      )
        return {
          outcome: "retryable",
          failure:
            failure instanceof Error
              ? failure
              : new Error("maintenance_pre_effect_failure", { cause: failure }),
        };
      throw failure;
    }
  }
}
