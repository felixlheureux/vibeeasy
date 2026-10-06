import {
  formatDeploymentId,
  formatProjectId,
  newUuidV7,
  productionCandidateScriptName,
} from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import type { DeploymentPhaseContext } from "../../../src/deployments/service.js";

/** Narrow phase fake's observed serving effect; real DB/FKs/settlement remain exercised. */
export async function activationReceipt(
  db: Database,
  context: DeploymentPhaseContext,
) {
  const [checkpoint] = await db
    .select()
    .from(schema.developmentCheckpoints)
    .where(eq(schema.developmentCheckpoints.id, context.checkpointId));
  const [project] = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, context.projectId));
  if (!checkpoint?.sourceBackupId || !project)
    throw new Error("Missing fixture source");
  await db
    .insert(schema.deploymentBuildArtifacts)
    .values({
      deploymentId: context.deploymentId,
      projectId: context.projectId,
      checkpointId: context.checkpointId,
      sourceBackupId: checkpoint.sourceBackupId,
      fingerprint: "a".repeat(64),
      objectKey: `fixture/${context.deploymentId}`,
      sizeBytes: 1,
      descriptor: {},
    })
    .onConflictDoNothing();
  await db
    .insert(schema.deploymentCandidates)
    .values({
      deploymentId: context.deploymentId,
      projectId: context.projectId,
      accountId: "1".repeat(32),
      namespace: "fixture",
      scriptName: productionCandidateScriptName(
        formatProjectId(context.projectId),
        formatDeploymentId(context.deploymentId),
      ),
      artifactFingerprint: "a".repeat(64),
      databaseId: newUuidV7(),
      uploadStartedAt: new Date(),
      providerTag: "fixture",
      providerEtag: "fixture",
      readyAt: new Date(),
    })
    .onConflictDoNothing();
  const [prior] = project.activeDeploymentId
    ? await db
        .select()
        .from(schema.deploymentActivations)
        .where(
          eq(
            schema.deploymentActivations.deploymentId,
            project.activeDeploymentId,
          ),
        )
    : [];
  await db
    .insert(schema.deploymentActivations)
    .values({
      deploymentId: context.deploymentId,
      projectId: context.projectId,
      previousDeploymentId: project.activeDeploymentId,
      expectedEtag: prior?.appliedEtag ?? null,
      generation: (prior?.generation ?? 0) + 1,
      appliedEtag: `fixture-${context.deploymentId}`,
      appliedAt: new Date(),
    })
    .onConflictDoNothing();
}
