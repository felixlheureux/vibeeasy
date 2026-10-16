import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import type { DatabaseScope } from "../database-scope.js";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceMutationAdmission } from "./admitted-operations.js";

export type IdleRetirementOutcome = "retired" | "cold" | "busy" | "unknown";

/** Clean retirement still admits and reads fresh Project existence before compute access. */
export class IdleRetirementService {
  constructor(
    private readonly withDatabase: DatabaseScope,
    private readonly admission: WorkspaceMutationAdmission,
    private readonly retireCompute: (
      projectId: string,
      intentId: string,
    ) => Promise<IdleRetirementOutcome>,
  ) {}

  retire(projectId: string, intentId: string): Promise<IdleRetirementOutcome> {
    return this.admission.withWorkspaceMutation(projectId, async () => {
      await this.withDatabase(async (db) => {
        const [project] = await db
          .select({ id: schema.projects.id })
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
          .limit(1);
        if (!project) throw new VibeEasyError("project.not_found");
      });
      return this.retireCompute(projectId, intentId);
    });
  }
}
