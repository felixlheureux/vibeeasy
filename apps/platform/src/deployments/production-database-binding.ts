import type { ProjectInternalId } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import { productionDatabaseFailure } from "./production-database.js";

const issued = Symbol("migration-ready-production-database");
/** Internal, provider-neutral publication capability. Never a public DTO. */
export interface ProductionDatabaseBinding {
  readonly [issued]: true;
  readonly projectId: ProjectInternalId;
  readonly deploymentId: string;
  readonly checkpointId: string;
  readonly manifestSha256: string;
  readonly resourceId: string;
  readonly resourceScope: string;
}

class IssuedProductionDatabaseBinding implements ProductionDatabaseBinding {
  readonly [issued] = true;
  #ready = true;
  constructor(
    readonly projectId: ProjectInternalId,
    readonly deploymentId: string,
    readonly checkpointId: string,
    readonly manifestSha256: string,
    readonly resourceId: string,
    readonly resourceScope: string,
  ) {
    Object.freeze(this);
  }
  static isIssued(value: unknown): boolean {
    return typeof value === "object" && value !== null && #ready in value;
  }
}

/** Read-only snapshot of durable readiness; trusted release caller authorizes Project first. */
export class ProductionDatabaseBindingResolver {
  constructor(
    private readonly db: Database,
    private readonly resourceScope: string,
  ) {}

  async resolve(
    projectId: ProjectInternalId,
    deploymentId: string,
    manifestSha256: string,
  ): Promise<ProductionDatabaseBinding> {
    try {
      const [input] = await this.db
        .select({
          deployment: schema.deployments,
          checkpoint: schema.developmentCheckpoints,
          backup: schema.developmentSourceBackups,
          database: schema.productionDatabases,
          run: schema.productionMigrationRuns,
        })
        .from(schema.deployments)
        .innerJoin(
          schema.developmentCheckpoints,
          and(
            eq(
              schema.developmentCheckpoints.id,
              schema.deployments.sourceCheckpointId,
            ),
            eq(
              schema.developmentCheckpoints.projectId,
              schema.deployments.projectId,
            ),
          ),
        )
        .innerJoin(
          schema.developmentSourceBackups,
          and(
            eq(
              schema.developmentSourceBackups.id,
              schema.developmentCheckpoints.sourceBackupId,
            ),
            eq(
              schema.developmentSourceBackups.projectId,
              schema.deployments.projectId,
            ),
          ),
        )
        .innerJoin(
          schema.productionDatabases,
          eq(
            schema.productionDatabases.projectId,
            schema.deployments.projectId,
          ),
        )
        .innerJoin(
          schema.productionMigrationRuns,
          and(
            eq(
              schema.productionMigrationRuns.deploymentId,
              schema.deployments.id,
            ),
            eq(
              schema.productionMigrationRuns.projectId,
              schema.deployments.projectId,
            ),
          ),
        )
        .where(
          and(
            eq(schema.deployments.id, deploymentId),
            eq(schema.deployments.projectId, projectId),
          ),
        )
        .limit(1);
      if (!input || !/^[0-9a-f]{64}$/.test(manifestSha256))
        throw productionDatabaseFailure("binding_not_ready");
      const { deployment, checkpoint, backup, database, run } = input;
      if (
        checkpoint.status !== "ready" ||
        !checkpoint.readyAt ||
        (deployment.sourceSha !== null &&
          backup.gitCommitSha !== deployment.sourceSha) ||
        !database.readyAt ||
        !database.providerId ||
        database.accountId !== this.resourceScope ||
        run.status !== "ready" ||
        !run.readyAt ||
        run.providerId !== database.providerId ||
        run.checkpointId !== checkpoint.id ||
        run.backupSha256 !== backup.sha256 ||
        run.manifestSha256 !== manifestSha256 ||
        run.appliedNames.length !== run.manifest.length ||
        run.manifest.some(
          (entry, index) => entry.name !== run.appliedNames[index],
        )
      )
        throw productionDatabaseFailure("binding_provenance_mismatch");
      return new IssuedProductionDatabaseBinding(
        projectId,
        deploymentId,
        checkpoint.id,
        manifestSha256,
        database.providerId,
        this.resourceScope,
      );
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw productionDatabaseFailure("binding_persistence_unavailable");
    }
  }
}

export function assertProductionDatabaseBinding(
  value: ProductionDatabaseBinding,
): void {
  if (!IssuedProductionDatabaseBinding.isIssued(value))
    throw productionDatabaseFailure("binding_not_issued");
}
