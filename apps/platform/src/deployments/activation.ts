import {
  formatDeploymentId,
  formatProjectId,
  type ProductionRoute,
  productionCandidateScriptName,
} from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, isNull } from "drizzle-orm";
import { publicationFailure } from "./publication.js";
import type { DeploymentPublisher } from "./publisher.js";
import type { DeploymentPhase, DeploymentPhaseContext } from "./service.js";

export interface RouteObservation {
  route: ProductionRoute;
}
export interface ProductionRoutes {
  inspect(
    projectId: string,
    signal: AbortSignal,
  ): Promise<RouteObservation | null>;
  replace(route: ProductionRoute, signal: AbortSignal): Promise<void>;
}

/** PostgreSQL intent → single admitted KV write → accepted/observed receipt. Settlement confirms business truth. */
export class DeploymentActivation implements DeploymentPhase {
  constructor(
    private readonly db: Database,
    private readonly publisher: Pick<DeploymentPublisher, "verifiedCandidate">,
    private readonly routes: ProductionRoutes,
    private readonly timeoutMs: number,
  ) {}

  private async intent(context: DeploymentPhaseContext) {
    const [value] = await this.db
      .select({
        intent: schema.deploymentActivations,
        candidate: schema.deploymentCandidates,
        deployment: schema.deployments,
      })
      .from(schema.deploymentActivations)
      .innerJoin(
        schema.deploymentCandidates,
        eq(
          schema.deploymentCandidates.deploymentId,
          schema.deploymentActivations.deploymentId,
        ),
      )
      .innerJoin(
        schema.deployments,
        eq(schema.deployments.id, schema.deploymentActivations.deploymentId),
      )
      .where(
        eq(schema.deploymentActivations.deploymentId, context.deploymentId),
      );
    if (!value) return null;
    if (
      value.intent.projectId !== context.projectId ||
      value.candidate.projectId !== context.projectId ||
      value.deployment.sourceCheckpointId !== context.checkpointId ||
      !value.candidate.readyAt
    )
      throw publicationFailure("activation_identity_invalid");
    const route: ProductionRoute = {
      version: "1",
      project: formatProjectId(context.projectId),
      deployment: formatDeploymentId(context.deploymentId),
      script: productionCandidateScriptName(
        formatProjectId(context.projectId),
        formatDeploymentId(context.deploymentId),
      ),
      fingerprint: value.candidate.artifactFingerprint,
      generation: String(value.intent.generation),
    };
    if (value.candidate.scriptName !== route.script)
      throw publicationFailure("activation_candidate_invalid");
    return { ...value.intent, route };
  }

  /** Final desired/cancellation fence. No provider I/O inside this transaction. */
  private async admit(context: DeploymentPhaseContext) {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, context.projectId))
        .for("update");
      const [deployment] = await tx
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.id, context.deploymentId))
        .for("update");
      const [existing] = await tx
        .select()
        .from(schema.deploymentActivations)
        .where(
          eq(schema.deploymentActivations.deploymentId, context.deploymentId),
        );
      if (existing) return false;
      const [health] = await tx
        .select()
        .from(schema.deploymentSteps)
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, context.deploymentId),
            eq(schema.deploymentSteps.key, "health"),
          ),
        );
      const [activation] = await tx
        .select()
        .from(schema.deploymentSteps)
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, context.deploymentId),
            eq(schema.deploymentSteps.key, "activate"),
          ),
        );
      if (
        !project ||
        !deployment ||
        deployment.projectId !== project.id ||
        deployment.sourceCheckpointId !== context.checkpointId ||
        project.desiredDeploymentId !== deployment.id ||
        project.archivedAt ||
        deployment.cancelRequestedAt ||
        health?.status !== "succeeded" ||
        activation?.status !== "running" ||
        deployment.status !== "deploying"
      )
        throw publicationFailure("activation_not_desired", "never");
      const [unconfirmed] = await tx
        .select()
        .from(schema.deploymentActivations)
        .where(
          and(
            eq(schema.deploymentActivations.projectId, project.id),
            isNull(schema.deploymentActivations.confirmedAt),
          ),
        );
      if (unconfirmed) throw publicationFailure("activation_unresolved");
      const [confirmed] = project.activeDeploymentId
        ? await tx
            .select()
            .from(schema.deploymentActivations)
            .where(
              eq(
                schema.deploymentActivations.deploymentId,
                project.activeDeploymentId,
              ),
            )
        : [];
      const [candidate] = project.activeDeploymentId
        ? await tx
            .select()
            .from(schema.deploymentCandidates)
            .where(
              eq(
                schema.deploymentCandidates.deploymentId,
                project.activeDeploymentId,
              ),
            )
        : [];
      if (
        project.activeDeploymentId &&
        (!confirmed?.confirmedAt || !candidate?.readyAt)
      )
        throw publicationFailure("activation_prior_integrity");
      await tx.insert(schema.deploymentActivations).values({
        deploymentId: deployment.id,
        projectId: project.id,
        previousDeploymentId: project.activeDeploymentId,
        generation: (confirmed?.generation ?? 0) + 1,
      });
      return true;
    });
  }

  private async observe(
    context: DeploymentPhaseContext,
    signal: AbortSignal,
  ): Promise<"succeeded" | "unknown"> {
    const intent = await this.intent(context);
    if (!intent) return "unknown";
    if (intent.appliedAt) return "succeeded";
    let value: RouteObservation | null;
    try {
      value = await this.routes.inspect(intent.route.project, signal);
    } catch (cause) {
      // The shared service maps a rejected observation to reconciling and owns
      // capture; keep the actual exception instead of a success-shaped unknown.
      throw publicationFailure(
        "activation_route_inspection_unknown",
        "unknown",
        cause,
      );
    }
    if (
      !value ||
      Object.entries(intent.route).some(
        ([key, expected]) =>
          value.route[key as keyof ProductionRoute] !== expected,
      )
    )
      return "unknown";
    const [receipt] = await this.db
      .update(schema.deploymentActivations)
      .set({
        appliedAt: intent.appliedAt ?? new Date(),
      })
      .where(
        and(
          eq(schema.deploymentActivations.deploymentId, context.deploymentId),
          eq(schema.deploymentActivations.generation, intent.generation),
        ),
      )
      .returning();
    if (!receipt) throw publicationFailure("activation_receipt_missing");
    return "succeeded";
  }

  async execute(context: DeploymentPhaseContext): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const signal = controller.signal;
      // Permanent intent is inspect-first, including lost admission/PUT responses.
      if (!(await this.intent(context))) {
        await this.publisher.verifiedCandidate(context, signal);
        signal.throwIfAborted();
        if (await this.admit(context)) {
          const intent = await this.intent(context);
          if (!intent) throw publicationFailure("activation_intent_missing");
          await this.routes.replace(intent.route, signal);
          // Accepted write is sufficient. KV read-after-write may still return old/null.
          const [receipt] = await this.db
            .update(schema.deploymentActivations)
            .set({ appliedAt: new Date() })
            .where(
              and(
                eq(
                  schema.deploymentActivations.deploymentId,
                  context.deploymentId,
                ),
                eq(schema.deploymentActivations.generation, intent.generation),
              ),
            )
            .returning();
          if (!receipt) throw publicationFailure("activation_receipt_missing");
        }
      }
      if ((await this.observe(context, signal)) !== "succeeded")
        throw publicationFailure("activation_route_unknown");
    } finally {
      clearTimeout(timer);
    }
  }

  async reconcile(
    context: DeploymentPhaseContext,
  ): Promise<"succeeded" | "retry_safe" | "unknown"> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      // No intent proves no admission; an admitted missing/old route proves nothing about a late PUT.
      if (!(await this.intent(context))) return "retry_safe";
      return await this.observe(context, controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }
}
