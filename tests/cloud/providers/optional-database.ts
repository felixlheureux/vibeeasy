import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseProjectId } from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { productionD1Name } from "../../../apps/platform/src/deployments/production-database.js";
import {
  SOURCE_ONLY_ACCEPTANCE_REF,
  SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
} from "../../../apps/platform/src/projects/templates/registry.js";
import type { ProductionReleaseFixture } from "./production-release.js";

/** Catalog setup only. All Project/source/checkpoint/DB mutations use MCP. */
export class OptionalDatabaseFixture {
  readonly key = "acceptance-source-only";
  private registered = false;
  private attempted = false;
  private directory = "";
  private readonly createdAt = new Date();
  constructor(
    private readonly release: ProductionReleaseFixture,
    private readonly runId: string,
  ) {}

  async preflight() {
    await this.release.db.execute(
      sql`select database_enabled from projects limit 0`,
    );
    const result = await this.release.db.execute(
      sql`select is_nullable from information_schema.columns where table_name = 'development_checkpoints' and column_name = 'snapshot_id'`,
    );
    if (result.rows[0]?.is_nullable !== "YES")
      throw new Error(
        "PREFLIGHT: optional database migrations 0013–0015 required",
      );
    const candidates = await this.release.db.execute(
      sql`select is_nullable from information_schema.columns where table_name = 'deployment_candidates' and column_name = 'database_id'`,
    );
    if (candidates.rows[0]?.is_nullable !== "YES")
      throw new Error(
        "PREFLIGHT: optional publication migration 0015 required",
      );
    if (
      await this.release.db.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, this.key),
      })
    )
      throw new Error(
        "PREFLIGHT: acceptance catalog already exists; inspect prior ownership",
      );
  }

  async register() {
    this.directory = await mkdtemp(join(tmpdir(), "vibeeasy-optional-db-"));
    await writeFile(
      join(this.directory, "ownership.json"),
      JSON.stringify({
        runId: this.runId,
        key: this.key,
        versionId: SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
        sourceRef: SOURCE_ONLY_ACCEPTANCE_REF,
        createdAt: this.createdAt.toISOString(),
      }),
      { mode: 0o600 },
    );
    this.attempted = true;
    await this.release.db.transaction(async (tx) => {
      await tx.insert(schema.projectTemplates).values({
        key: this.key,
        createEnabled: true,
        createdAt: this.createdAt,
      });
      await tx.insert(schema.projectTemplateVersions).values({
        id: SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
        templateKey: this.key,
        version: "1",
        sourceRef: SOURCE_ONLY_ACCEPTANCE_REF,
        databaseEnabled: false,
        createdAt: this.createdAt,
      });
      await tx
        .update(schema.projectTemplates)
        .set({ activeVersionId: SOURCE_ONLY_ACCEPTANCE_VERSION_ID })
        .where(eq(schema.projectTemplates.key, this.key));
    });
    this.registered = true;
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
    if (this.attempted && !this.registered)
      throw new Error(
        `CLEANUP: catalog commit unknown; receipt retained at ${this.directory}`,
      );
    if (!this.registered) return;
    await this.release.db.transaction(async (tx) => {
      const catalog = await tx.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, this.key),
      });
      const version = await tx.query.projectTemplateVersions.findFirst({
        where: eq(
          schema.projectTemplateVersions.id,
          SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
        ),
      });
      if (
        catalog?.createdAt.getTime() !== this.createdAt.getTime() ||
        catalog.activeVersionId !== SOURCE_ONLY_ACCEPTANCE_VERSION_ID ||
        version?.createdAt.getTime() !== this.createdAt.getTime() ||
        version.sourceRef !== SOURCE_ONLY_ACCEPTANCE_REF ||
        version.templateKey !== this.key ||
        version.databaseEnabled !== false
      )
        throw new Error(
          "CLEANUP: catalog receipt ownership mismatch; retained",
        );
      const remaining = await tx.query.projects.findFirst({
        where: eq(
          schema.projects.templateVersionId,
          SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
        ),
      });
      if (remaining)
        throw new Error(
          "CLEANUP: acceptance catalog still referenced; retained",
        );
      await tx
        .update(schema.projectTemplates)
        .set({ activeVersionId: null })
        .where(eq(schema.projectTemplates.key, this.key));
      await tx
        .delete(schema.projectTemplateVersions)
        .where(
          eq(
            schema.projectTemplateVersions.id,
            SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
          ),
        );
      await tx
        .delete(schema.projectTemplates)
        .where(eq(schema.projectTemplates.key, this.key));
    });
    if (
      await this.release.db.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, this.key),
      })
    )
      throw new Error("CLEANUP: acceptance catalog remains");
  }
}
