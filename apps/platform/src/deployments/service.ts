import type { ListDeploymentsInput } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, inArray, ne } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";
import { readDeploymentObservation } from "./observation.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";

export { DeploymentPhaseFailure } from "./phase-failure.js";

export const deploymentStepKeys = schema.deploymentStepKeys;
export type DeploymentStepKey = (typeof deploymentStepKeys)[number];
export interface DeploymentPhaseContext {
  deploymentId: string;
  projectId: string;
  checkpointId: string;
}
/** Results/artifacts belong to durable phase-owned storage, never Workflow payloads. */
export interface DeploymentPhase {
  execute(context: DeploymentPhaseContext): Promise<void>;
  /** Exact-effect inspection may settle owned temporary compute, never repeat phase work. */
  reconcile(
    context: DeploymentPhaseContext,
  ): Promise<"succeeded" | "retry_safe" | "unknown">;
}
export type DeploymentPhases = Partial<
  Record<DeploymentStepKey, DeploymentPhase>
>;

export type DeploymentStepResult =
  | "succeeded"
  | "stopped"
  | "failed"
  | "reconciling";

/** PostgreSQL owns admission/settlement; the Workflow only schedules these methods. */
export class DeploymentService {
  constructor(
    private readonly db: Database,
    private readonly phases: DeploymentPhases = {},
    private readonly appsDomain?: string,
  ) {}

  production(actor: Principal, projectId: string) {
    return readDeploymentObservation(
      this.db,
      actor,
      { kind: "production", project_id: projectId },
      this.appsDomain,
    );
  }
  inspect(actor: Principal, projectId: string, deploymentId: string) {
    return readDeploymentObservation(
      this.db,
      actor,
      { kind: "inspect", project_id: projectId, deployment_id: deploymentId },
      this.appsDomain,
    );
  }
  history(actor: Principal, input: ListDeploymentsInput) {
    return readDeploymentObservation(
      this.db,
      actor,
      { kind: "history", ...input },
      this.appsDomain,
    );
  }

  private async locked<T>(
    id: string,
    action: (
      tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
      deployment: typeof schema.deployments.$inferSelect,
      project: typeof schema.projects.$inferSelect,
    ) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      const [identity] = await tx
        .select({ projectId: schema.deployments.projectId })
        .from(schema.deployments)
        .where(eq(schema.deployments.id, id));
      if (!identity)
        throw new VibeEasyError("deployment.failed", {
          cause: new Error("deployment_missing"),
        });
      // Same lock order as checkpoint finalization: Project, then deployment.
      const [project] = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, identity.projectId))
        .for("update");
      const [deployment] = await tx
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.id, id))
        .for("update");
      if (!project || !deployment)
        throw new VibeEasyError("deployment.failed", {
          cause: new Error("deployment_missing"),
        });
      return action(tx, deployment, project);
    });
  }

  /** A retained active status is the Project execution claim, including unknown effects. */
  async admit(id: string): Promise<"ready" | "queued" | "stopped"> {
    return this.locked(id, async (tx, deployment, project) => {
      if (["succeeded", "cancelled", "superseded"].includes(deployment.status))
        return "stopped";
      // Existing owners must reach their phase settlement/supersession gate.
      if (["building", "deploying", "reconciling"].includes(deployment.status))
        return "ready";
      if (
        project.desiredDeploymentId !== id ||
        deployment.cancelRequestedAt ||
        project.archivedAt
      )
        return "ready"; // runPhase records skipped/terminal truth without claiming compute.
      const [owner] = await tx
        .select({ id: schema.deployments.id })
        .from(schema.deployments)
        .where(
          and(
            eq(schema.deployments.projectId, project.id),
            ne(schema.deployments.id, id),
            inArray(schema.deployments.status, [
              "building",
              "deploying",
              "reconciling",
            ]),
          ),
        )
        .limit(1);
      if (owner) return "queued";
      const [checkpoint] = await tx
        .select()
        .from(schema.developmentCheckpoints)
        .where(
          and(
            eq(schema.developmentCheckpoints.id, deployment.sourceCheckpointId),
            eq(schema.developmentCheckpoints.projectId, project.id),
          ),
        );
      if (checkpoint?.status !== "ready" || checkpoint.reason !== "manual")
        throw new VibeEasyError("deployment.failed", {
          cause: new Error("deployment_source_invalid"),
        });
      // A failed suffix must prove retry safety in runPhase before reacquiring ownership.
      if (deployment.status === "failed") return "ready";
      await tx
        .update(schema.deployments)
        .set({
          status: "building",
          startedAt: deployment.startedAt ?? new Date(),
          finishedAt: null,
        })
        .where(eq(schema.deployments.id, id));
      return "ready";
    });
  }

  async runPhase(
    id: string,
    key: DeploymentStepKey,
  ): Promise<DeploymentStepResult> {
    const admitted = await this.locked(id, async (tx, deployment, project) => {
      await tx
        .insert(schema.deploymentSteps)
        .values(
          deploymentStepKeys.map((step) => ({ deploymentId: id, key: step })),
        )
        .onConflictDoNothing();
      const steps = await tx
        .select()
        .from(schema.deploymentSteps)
        .where(eq(schema.deploymentSteps.deploymentId, id));
      const current = steps.find((step) => step.key === key);
      if (!current) throw new Error("deployment_step_missing");
      // Never erase an unresolved in-flight effect, even after supersession/cancel.
      if (current.status === "running" || current.status === "reconciling") {
        await tx
          .update(schema.deploymentSteps)
          .set({ status: "reconciling", errorCode: "deployment.failed" })
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, id),
              eq(schema.deploymentSteps.key, key),
            ),
          );
        await tx
          .update(schema.deployments)
          .set({ status: "reconciling", finishedAt: null })
          .where(eq(schema.deployments.id, id));
        return {
          mode: "inspect" as const,
          attempt: current.attempt,
          deployment,
        };
      }
      if (current.status === "succeeded")
        return { result: "succeeded" as const };
      if (["succeeded", "cancelled", "superseded"].includes(deployment.status))
        return { result: "stopped" as const };
      if (
        steps.some(
          (step) => step.status === "running" || step.status === "reconciling",
        )
      )
        return { result: "reconciling" as const };
      const stopped =
        deployment.cancelRequestedAt || project.archivedAt
          ? "cancelled"
          : project.desiredDeploymentId !== id
            ? "superseded"
            : undefined;
      if (stopped) {
        await tx
          .update(schema.deployments)
          .set({ status: stopped, finishedAt: new Date() })
          .where(eq(schema.deployments.id, id));
        await tx
          .update(schema.deploymentSteps)
          .set({ status: "skipped", retrySafe: false, finishedAt: new Date() })
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, id),
              inArray(schema.deploymentSteps.status, ["pending", "failed"]),
            ),
          );
        return { result: "stopped" as const };
      }
      if (
        deploymentStepKeys
          .slice(0, deploymentStepKeys.indexOf(key))
          .some(
            (prior) =>
              steps.find((step) => step.key === prior)?.status !== "succeeded",
          )
      )
        return { result: "failed" as const };
      if (
        current.status === "skipped" ||
        (current.status === "failed" && !current.retrySafe)
      )
        return { result: "failed" as const };
      if (!deployment.sourceCheckpointId)
        throw new VibeEasyError("deployment.failed", {
          cause: new Error("deployment_source_invalid"),
        });
      const [checkpoint] = await tx
        .select()
        .from(schema.developmentCheckpoints)
        .where(
          and(
            eq(schema.developmentCheckpoints.id, deployment.sourceCheckpointId),
            eq(schema.developmentCheckpoints.projectId, project.id),
          ),
        );
      if (checkpoint?.status !== "ready" || checkpoint.reason !== "manual")
        throw new VibeEasyError("deployment.failed", {
          cause: new Error("deployment_source_invalid"),
        });
      // Recheck even when Workflow admission is cached after a named restart.
      // The Project lock serializes this query + claim; the unique index is the backstop.
      const [owner] = await tx
        .select({ id: schema.deployments.id })
        .from(schema.deployments)
        .where(
          and(
            eq(schema.deployments.projectId, project.id),
            ne(schema.deployments.id, id),
            inArray(schema.deployments.status, [
              "building",
              "deploying",
              "reconciling",
            ]),
          ),
        )
        .limit(1);
      if (owner) return { result: "reconciling" as const };
      await tx
        .update(schema.deploymentSteps)
        .set({
          status: "running",
          attempt: current.attempt + 1,
          retrySafe: false,
          errorCode: null,
          startedAt: new Date(),
          finishedAt: null,
        })
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, id),
            eq(schema.deploymentSteps.key, key),
          ),
        );
      await tx
        .update(schema.deployments)
        .set({
          status: key === "build" ? "building" : "deploying",
          startedAt: deployment.startedAt ?? new Date(),
          finishedAt: null,
          errorCode: null,
        })
        .where(eq(schema.deployments.id, id));
      return {
        mode: "execute" as const,
        attempt: current.attempt + 1,
        deployment,
      };
    });
    if (admitted.result) return admitted.result;
    if (!admitted.deployment.sourceCheckpointId)
      throw new VibeEasyError("deployment.failed", {
        cause: new Error("deployment_source_invalid"),
      });
    const context = {
      deploymentId: id,
      projectId: admitted.deployment.projectId,
      checkpointId: admitted.deployment.sourceCheckpointId,
    };
    const phase = this.phases[key];
    if (admitted.mode === "inspect") {
      let observation: "succeeded" | "retry_safe" | "unknown" = "unknown";
      try {
        observation = (await phase?.reconcile(context)) ?? "unknown";
      } catch {
        /* inspection failure proves nothing */
      }
      if (observation === "unknown") return "reconciling";
      return this.settle(
        id,
        key,
        admitted.attempt,
        observation === "succeeded" ? "succeeded" : "failed",
        observation === "retry_safe",
      );
    }
    try {
      if (!phase)
        throw new DeploymentPhaseFailure(
          "never",
          new Error("deployment_phase_not_implemented"),
        );
      await phase.execute(context);
    } catch (error) {
      const outcome =
        error instanceof DeploymentPhaseFailure ? error.outcome : "unknown";
      return this.settle(
        id,
        key,
        admitted.attempt,
        outcome === "unknown" ? "reconciling" : "failed",
        outcome === "safe",
      );
    }
    // A failed local commit after provider success cannot authorize replay.
    try {
      return await this.settle(id, key, admitted.attempt, "succeeded", false);
    } catch (error) {
      try {
        await this.settle(id, key, admitted.attempt, "reconciling", false);
      } catch {
        /* durable running claim remains inspect-first */
      }
      throw new VibeEasyError("deployment.failed", { cause: error });
    }
  }

  private async settle(
    id: string,
    key: DeploymentStepKey,
    attempt: number,
    status: "succeeded" | "failed" | "reconciling",
    retrySafe: boolean,
  ): Promise<DeploymentStepResult> {
    return this.locked(id, async (tx, deployment, project) => {
      // A commit whose response was lost is already terminal. Never demote it or
      // move the serving/business pointer back after a later release.
      if (deployment.status === "succeeded") return "succeeded";
      const [updated] = await tx
        .update(schema.deploymentSteps)
        .set({
          status,
          retrySafe,
          errorCode: status === "succeeded" ? null : "deployment.failed",
          finishedAt: status === "reconciling" ? null : new Date(),
        })
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, id),
            eq(schema.deploymentSteps.key, key),
            eq(schema.deploymentSteps.attempt, attempt),
            inArray(schema.deploymentSteps.status, ["running", "reconciling"]),
          ),
        )
        .returning();
      if (!updated) return "reconciling";
      const [activation] =
        key === "activate"
          ? await tx
              .select()
              .from(schema.deploymentActivations)
              .where(eq(schema.deploymentActivations.deploymentId, id))
          : [];
      if (
        key === "activate" &&
        status === "succeeded" &&
        !activation?.appliedAt &&
        project.desiredDeploymentId === id &&
        !deployment.cancelRequestedAt &&
        !project.archivedAt
      )
        throw new Error("activation_serving_receipt_missing");
      if (
        key === "activate" &&
        status === "succeeded" &&
        activation?.appliedAt &&
        activation?.previousDeploymentId !== project.activeDeploymentId
      )
        throw new Error("activation_business_pointer_conflict");
      // Admitted R2 cutover may be serving even after desired/cancel changes.
      // Confirm observed reality; supersession cannot fabricate external rollback.
      const servingConfirmed =
        key === "activate" && status === "succeeded" && !!activation?.appliedAt;
      const stopped = servingConfirmed
        ? undefined
        : deployment.cancelRequestedAt || project.archivedAt
          ? "cancelled"
          : project.desiredDeploymentId !== id
            ? "superseded"
            : undefined;
      const productStatus =
        status === "reconciling"
          ? "reconciling"
          : (stopped ??
            (status === "failed"
              ? "failed"
              : key === "activate"
                ? "succeeded"
                : key === "build"
                  ? "building"
                  : "deploying"));
      await tx
        .update(schema.deployments)
        .set({
          status: productStatus,
          errorCode: status === "succeeded" ? null : "deployment.failed",
          finishedAt: [
            "succeeded",
            "failed",
            "superseded",
            "cancelled",
          ].includes(productStatus)
            ? new Date()
            : null,
        })
        .where(eq(schema.deployments.id, id));
      if (productStatus === "succeeded") {
        await tx
          .update(schema.projects)
          .set({ activeDeploymentId: id })
          .where(eq(schema.projects.id, project.id));
        await tx
          .update(schema.deploymentActivations)
          .set({ confirmedAt: new Date() })
          .where(eq(schema.deploymentActivations.deploymentId, id));
      }
      return status === "succeeded" && stopped ? "stopped" : status;
    });
  }
}
