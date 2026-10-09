import { parseProjectId } from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { productionD1Name } from "../../../apps/platform/src/deployments/production-database.js";
import type { ProductionReleaseFixture } from "./production-release.js";

/** Read-only provider assertions for Projects created through the dashboard session path. */
export class OptionalDatabaseFixture {
  constructor(private readonly release: ProductionReleaseFixture) {}

  async preflight() {
    await this.release.db.execute(
      sql`select database_enabled from projects limit 0`,
    );
    for (const [table, column] of [
      ["development_checkpoints", "snapshot_id"],
      ["deployment_candidates", "database_id"],
    ]) {
      const result = await this.release.db.execute(
        sql`select is_nullable from information_schema.columns where table_name = ${table} and column_name = ${column}`,
      );
      if (result.rows[0]?.is_nullable !== "YES")
        throw new Error("PREFLIGHT: optional database migrations required");
    }
  }

  async checkpoint(projectId: string) {
    const project = await this.release.db.query.projects.findFirst({
      where: eq(schema.projects.id, projectId),
    });
    if (!project?.currentDevelopmentCheckpointId)
      throw new Error("PROVIDER_ASSERTION: no current checkpoint");
    const checkpoint =
      await this.release.db.query.developmentCheckpoints.findFirst({
        where: eq(
          schema.developmentCheckpoints.id,
          project.currentDevelopmentCheckpointId,
        ),
      });
    if (
      !checkpoint ||
      checkpoint.projectId !== projectId ||
      checkpoint.status !== "ready" ||
      !checkpoint.sourceBackupId
    )
      throw new Error(
        "PROVIDER_ASSERTION: exact ready source checkpoint missing",
      );
    const source =
      await this.release.db.query.developmentSourceBackups.findFirst({
        where: eq(
          schema.developmentSourceBackups.id,
          checkpoint.sourceBackupId,
        ),
      });
    if (!source || source.projectId !== projectId)
      throw new Error("PROVIDER_ASSERTION: source ownership/SHA mismatch");
    return { checkpoint, source };
  }

  async noDatabase(publicId: string) {
    const id = parseProjectId(publicId);
    const rows = await this.release.db.query.developmentDbSnapshots.findMany({
      where: eq(schema.developmentDbSnapshots.projectId, id),
      limit: 1,
    });
    if (rows.length || (await this.release.inventory(id)).databases.length)
      throw new Error(
        "PROVIDER_ASSERTION: unused capability created DB ownership",
      );
    // Names locate absence only; they never authorize adoption/deletion.
    for (const env of ["dev", "test", "prd"] as const) {
      const name = await productionD1Name(id, env);
      const databases = await this.release.request(
        `/d1/database?name=${encodeURIComponent(name)}&per_page=2`,
      );
      if (!Array.isArray(databases) || databases.length)
        throw new Error("PROVIDER_ASSERTION: never-DB Project has provider D1");
    }
  }

  async candidate(projectId: string, deploymentId: string) {
    const inventory = await this.release.inventory(projectId);
    const candidate = inventory.candidates.find(
      (c) => c.deploymentId === deploymentId,
    );
    if (!candidate)
      throw new Error("PROVIDER_ASSERTION: exact candidate missing");
    const envelope = (await this.release.request(
      `/workers/dispatch/namespaces/${candidate.namespace}/scripts/${candidate.scriptName}/settings`,
    )) as {
      settings?: {
        bindings?: { name: string; type: string; database_id?: string }[];
      };
      bindings?: { name: string; type: string; database_id?: string }[];
    } | null;
    const bindings = (envelope?.settings ?? envelope)?.bindings;
    if (!bindings)
      throw new Error("PROVIDER_ASSERTION: candidate settings missing");
    const db = bindings.filter((b) => b.name === "DB" || b.type === "d1");
    if (candidate.databaseId === null) {
      if (db.length)
        throw new Error(
          "PROVIDER_ASSERTION: source-only candidate has DB binding",
        );
      const steps = await this.release.db.query.deploymentSteps.findMany({
        where: eq(schema.deploymentSteps.deploymentId, deploymentId),
        limit: 7,
      });
      const skipped = steps.filter(
        (step) => step.key === "database" || step.key === "migrate",
      );
      if (
        steps.length !== 6 ||
        skipped.length !== 2 ||
        skipped.some((step) => step.status !== "skipped" || step.attempt !== 0)
      )
        throw new Error(
          "PROVIDER_ASSERTION: database/migrate were attempted for source-only release",
        );
    } else if (
      db.length !== 1 ||
      db[0]?.type !== "d1" ||
      db[0]?.name !== "DB" ||
      db[0]?.database_id !== candidate.databaseId
    ) {
      throw new Error("PROVIDER_ASSERTION: candidate DB identity mismatch");
    }
    return candidate;
  }

  async cleanup() {
    // This fixture owns no catalog/provider mutations; Project cleanup belongs to release acceptance.
  }
}
