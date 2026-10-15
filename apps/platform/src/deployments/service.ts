import {
  formatDeploymentId,
  formatProjectId,
  InspectDeploymentInputSchema,
  type ListDeploymentsInput,
  parseDeploymentId,
} from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, inArray, ne } from "drizzle-orm";
import { type DiagnosticContext, VibeEasyError } from "../errors.js";
import type { Principal } from "../principal.js";
import { ProjectsService } from "../projects/service.js";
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

// Skipped phases satisfy ordering; terminal cancellation is checked separately.
const satisfied = (status: string | undefined) =>
  status === "succeeded" || status === "skipped";

export type DeploymentStepResult =
  | "succeeded"
  | "stopped"
  | "failed"
  | "reconciling";

/** Narrow execution evidence/control port; durable eligibility remains in this service. */
export interface DeploymentExecutionControl {
  status(operationId: string): Promise<string>;
  restartFrom(
    operationId: string,
    step: { name: DeploymentStepKey | "admission"; type: "do" },
  ): Promise<void>;
  terminate(operationId: string): Promise<string>;
}

/** PostgreSQL owns admission/settlement; the Workflow only schedules these methods. */
export class DeploymentService {
  constructor(
    private readonly db: Database,
    private readonly phases: DeploymentPhases = {},
    private readonly appsDomain?: string,
    private readonly control?: DeploymentExecutionControl,
    private readonly captureFailure?: (
      cause: unknown,
      context: DiagnosticContext,
    ) => void,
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

  private controlIdentity(
    actor: Principal,
    projectId: string,
    deploymentId: string,
  ) {
    if (
      !InspectDeploymentInputSchema.safeParse({
        project_id: projectId,
        deployment_id: deploymentId,
      }).success
    )
      throw new VibeEasyError("request.validation_failed");
    return {
      id: parseDeploymentId(deploymentId),
      authorization: { actor, projectId },
    };
  }

  private controlState(
    identity: ReturnType<DeploymentService["controlIdentity"]>,
    cancelIntent = false,
  ) {
    return this.locked(
      identity.id,
      async (tx, deployment, project) => {
        if (
          cancelIntent &&
          !["succeeded", "cancelled", "superseded"].includes(
            deployment.status,
          ) &&
          project.activeDeploymentId !== deployment.id
        ) {
          const cancelRequestedAt = deployment.cancelRequestedAt ?? new Date();
          await tx
            .update(schema.deployments)
            .set({ cancelRequestedAt })
            .where(eq(schema.deployments.id, deployment.id));
          deployment = { ...deployment, cancelRequestedAt };
        }
        const steps = await tx
          .select()
          .from(schema.deploymentSteps)
          .where(eq(schema.deploymentSteps.deploymentId, deployment.id))
          .limit(deploymentStepKeys.length);
        const [activation] = await tx
          .select()
          .from(schema.deploymentActivations)
          .where(eq(schema.deploymentActivations.deploymentId, deployment.id));
        return { deployment, project, steps, activation };
      },
      identity.authorization,
    );
  }

  private executionControl() {
    if (!this.control)
      throw new VibeEasyError("deployment.execution_unavailable", {
        cause: new Error("deployment_control_unconfigured"),
      });
    return this.control;
  }

  private async executionStatus(id: string): Promise<string> {
    try {
      return await this.executionControl().status(id);
    } catch (cause) {
      throw new VibeEasyError("deployment.execution_unavailable", { cause });
    }
  }

  /** A step-attempt owns one restart request. Its uncertain response never permits another restart. */
  async retry(actor: Principal, projectId: string, deploymentId: string) {
    const identity = this.controlIdentity(actor, projectId, deploymentId);
    const observe = () => this.inspect(actor, projectId, deploymentId);
    let state = await this.controlState(identity);
    if (
      state.deployment.status === "succeeded" ||
      state.project.activeDeploymentId === identity.id
    )
      return observe();
    const uncertain = deploymentStepKeys
      .map((key) => state.steps.find((step) => step.key === key))
      .find(
        (step) => step?.status === "running" || step?.status === "reconciling",
      );
    // Already-admitted effects can reconcile even after cancellation/supersession.
    if (
      !uncertain &&
      (state.project.desiredDeploymentId !== identity.id ||
        state.project.archivedAt ||
        state.deployment.cancelRequestedAt ||
        ["cancelled", "superseded"].includes(state.deployment.status))
    )
      throw new VibeEasyError("deployment.retry_not_allowed");
    const status = await this.executionStatus(identity.id);
    const terminal = ["errored", "terminated", "complete"].includes(status);
    let anchor: typeof schema.deploymentSteps.$inferSelect | undefined;
    if (uncertain) {
      // Do not inspect/settle controlled compute while the Workflow still owns a live callback.
      if (!terminal) throw new VibeEasyError("deployment.outcome_unknown");
      await this.controlState(identity); // fresh authorization before provider inspection
      await this.runPhase(identity.id, uncertain.key, true);
      state = await this.controlState(identity);
      if (
        ["succeeded", "cancelled", "superseded"].includes(
          state.deployment.status,
        )
      )
        return observe();
      anchor = state.steps.find((step) => step.key === uncertain.key);
      if (
        !anchor ||
        (anchor.status !== "succeeded" &&
          !(anchor.status === "failed" && anchor.retrySafe))
      )
        throw new VibeEasyError("deployment.outcome_unknown");
    }
    const first = deploymentStepKeys
      .map((key) => state.steps.find((step) => step.key === key))
      .find((step) => !satisfied(step?.status));
    const queuedAdmission =
      state.deployment.status === "queued" &&
      state.steps.every((step) => step.status === "pending");
    const target = anchor ?? first;
    const key = target?.key ?? (queuedAdmission ? "build" : undefined);
    if (!key) throw new VibeEasyError("deployment.retry_not_allowed");
    const attempt = target?.attempt ?? 0;
    if (target?.restartRequestedAt) {
      if (target.restartConfirmedAt) return observe();
      if (
        ["queued", "running", "waiting", "paused", "waitingForPause"].includes(
          status,
        )
      ) {
        await this.confirmRestart(identity, key, attempt);
        return observe();
      }
      throw new VibeEasyError("deployment.outcome_unknown");
    }
    if (!terminal) throw new VibeEasyError("deployment.outcome_unknown");
    if (
      !queuedAdmission &&
      !anchor &&
      !(target?.status === "failed" && target.retrySafe)
    )
      throw new VibeEasyError("deployment.retry_not_allowed");
    const admitted = await this.locked(
      identity.id,
      async (tx, deployment, project) => {
        if (
          deployment.status === "succeeded" ||
          project.activeDeploymentId === identity.id
        )
          return false;
        if (
          project.desiredDeploymentId !== identity.id ||
          project.archivedAt ||
          deployment.cancelRequestedAt ||
          ["cancelled", "superseded"].includes(deployment.status)
        )
          throw new VibeEasyError("deployment.retry_not_allowed");
        await tx
          .insert(schema.deploymentSteps)
          .values(
            deploymentStepKeys.map((key) => ({
              deploymentId: identity.id,
              key,
            })),
          )
          .onConflictDoNothing();
        const steps = await tx
          .select()
          .from(schema.deploymentSteps)
          .where(eq(schema.deploymentSteps.deploymentId, identity.id))
          .limit(deploymentStepKeys.length);
        const current = steps.find((step) => step.key === key);
        if (!current || current.attempt !== attempt) return false;
        if (current.restartRequestedAt) return false;
        const [activation] = await tx
          .select()
          .from(schema.deploymentActivations)
          .where(eq(schema.deploymentActivations.deploymentId, identity.id));
        if (
          steps.some(
            (step) =>
              step.status === "running" || step.status === "reconciling",
          ) ||
          (activation && !activation.confirmedAt)
        )
          throw new VibeEasyError("deployment.outcome_unknown");
        if (
          queuedAdmission
            ? steps.some((step) => step.status !== "pending")
            : !(current.status === "failed" && current.retrySafe) &&
              !(anchor && current.status === "succeeded")
        )
          throw new VibeEasyError("deployment.retry_not_allowed");
        if (
          deploymentStepKeys
            .slice(0, deploymentStepKeys.indexOf(key))
            .some(
              (prior) =>
                !satisfied(steps.find((step) => step.key === prior)?.status),
            )
        )
          throw new VibeEasyError("deployment.retry_not_allowed");
        const [checkpoint] = await tx
          .select()
          .from(schema.developmentCheckpoints)
          .where(
            and(
              eq(
                schema.developmentCheckpoints.id,
                deployment.sourceCheckpointId,
              ),
              eq(schema.developmentCheckpoints.projectId, project.id),
            ),
          );
        if (checkpoint?.status !== "ready" || checkpoint.reason !== "manual")
          throw new VibeEasyError("deployment.retry_not_allowed");
        const [owner] = await tx
          .select({ id: schema.deployments.id })
          .from(schema.deployments)
          .where(
            and(
              eq(schema.deployments.projectId, project.id),
              ne(schema.deployments.id, identity.id),
              inArray(schema.deployments.status, [
                "building",
                "deploying",
                "reconciling",
              ]),
            ),
          )
          .limit(1);
        if (owner) throw new VibeEasyError("deployment.outcome_unknown");
        await tx
          .update(schema.deploymentSteps)
          .set({ restartRequestedAt: new Date(), restartConfirmedAt: null })
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, identity.id),
              eq(schema.deploymentSteps.key, key),
              eq(schema.deploymentSteps.attempt, attempt),
            ),
          );
        // Claim execution before releasing the lock, even when Workflow admission is cached.
        await tx
          .update(schema.deployments)
          .set({
            status: key === "build" ? "building" : "deploying",
            finishedAt: null,
          })
          .where(eq(schema.deployments.id, identity.id));
        return true;
      },
      identity.authorization,
    );
    if (!admitted) return observe();
    try {
      await this.executionControl().restartFrom(identity.id, {
        name: queuedAdmission ? "admission" : key,
        type: "do",
      });
      await this.confirmRestart(identity, key, attempt);
    } catch (cause) {
      // Exact durable phase progress or a transition away from the prior terminal execution proves acceptance.
      const fresh = await this.controlState(identity);
      const step = fresh.steps.find((step) => step.key === key);
      if (
        fresh.deployment.status === "succeeded" ||
        (step &&
          (step.attempt > attempt ||
            step.status === "running" ||
            (step.status === "succeeded" && !anchor)))
      )
        return observe();
      let observed: string = "unknown";
      let failure = cause;
      try {
        observed = await this.executionStatus(identity.id);
      } catch (observation) {
        failure = new AggregateError(
          [cause, observation],
          "Deployment restart and status inspection failed",
          { cause },
        );
      }
      if (
        ["queued", "running", "waiting", "paused", "waitingForPause"].includes(
          observed,
        )
      ) {
        await this.confirmRestart(identity, key, attempt);
        return observe();
      }
      throw new VibeEasyError("deployment.outcome_unknown", { cause: failure });
    }
    return observe();
  }

  private confirmRestart(
    identity: ReturnType<DeploymentService["controlIdentity"]>,
    key: DeploymentStepKey,
    attempt: number,
  ) {
    return this.locked(
      identity.id,
      async (tx) => {
        const [step] = await tx
          .select()
          .from(schema.deploymentSteps)
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, identity.id),
              eq(schema.deploymentSteps.key, key),
            ),
          );
        if (step?.attempt === attempt && step.restartRequestedAt)
          await tx
            .update(schema.deploymentSteps)
            .set({ restartConfirmedAt: new Date() })
            .where(
              and(
                eq(schema.deploymentSteps.deploymentId, identity.id),
                eq(schema.deploymentSteps.key, key),
                eq(schema.deploymentSteps.attempt, attempt),
              ),
            );
      },
      identity.authorization,
    );
  }

  /** Intent stops future admission; termination never establishes rollback or settles provider I/O. */
  async cancel(actor: Principal, projectId: string, deploymentId: string) {
    const identity = this.controlIdentity(actor, projectId, deploymentId);
    const observe = () => this.inspect(actor, projectId, deploymentId);
    let state = await this.controlState(identity, true);
    if (
      ["succeeded", "cancelled", "superseded"].includes(
        state.deployment.status,
      ) ||
      state.project.activeDeploymentId === identity.id
    )
      return observe();
    const uncertain = state.steps.find(
      (step) => step.status === "running" || step.status === "reconciling",
    );
    if (uncertain) {
      const status = await this.executionStatus(identity.id);
      if (!["errored", "terminated", "complete"].includes(status))
        return observe();
      await this.controlState(identity);
      await this.runPhase(identity.id, uncertain.key, true);
      state = await this.controlState(identity);
      if (
        ["succeeded", "cancelled", "superseded"].includes(
          state.deployment.status,
        )
      )
        return observe();
      if (
        state.steps.some(
          (step) => step.status === "running" || step.status === "reconciling",
        )
      )
        return observe();
    }
    // Persisted cancellation prevents new effects even if a delayed restart races termination.
    if (state.activation && !state.activation.confirmedAt) return observe();
    try {
      const stopped = await this.executionControl().terminate(identity.id);
      if (!["complete", "errored", "terminated"].includes(stopped))
        throw new VibeEasyError("deployment.outcome_unknown");
    } catch (cause) {
      throw new VibeEasyError("deployment.outcome_unknown", { cause });
    }
    await this.locked(
      identity.id,
      async (tx, deployment, project) => {
        if (
          ["succeeded", "cancelled", "superseded"].includes(
            deployment.status,
          ) ||
          project.activeDeploymentId === identity.id
        )
          return;
        const steps = await tx
          .select()
          .from(schema.deploymentSteps)
          .where(eq(schema.deploymentSteps.deploymentId, identity.id))
          .limit(deploymentStepKeys.length);
        const [activation] = await tx
          .select()
          .from(schema.deploymentActivations)
          .where(eq(schema.deploymentActivations.deploymentId, identity.id));
        if (
          !deployment.cancelRequestedAt ||
          steps.some(
            (step) =>
              step.status === "running" || step.status === "reconciling",
          ) ||
          (activation && !activation.confirmedAt)
        )
          return;
        await tx
          .update(schema.deployments)
          .set({ status: "cancelled", finishedAt: new Date() })
          .where(eq(schema.deployments.id, identity.id));
        await tx
          .insert(schema.deploymentSteps)
          .values(
            deploymentStepKeys.map((key) => ({
              deploymentId: identity.id,
              key,
            })),
          )
          .onConflictDoNothing();
        await tx
          .update(schema.deploymentSteps)
          .set({ status: "skipped", retrySafe: false, finishedAt: new Date() })
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, identity.id),
              inArray(schema.deploymentSteps.status, ["pending", "failed"]),
            ),
          );
      },
      identity.authorization,
    );
    return observe();
  }

  private async locked<T>(
    id: string,
    action: (
      tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
      deployment: typeof schema.deployments.$inferSelect,
      project: typeof schema.projects.$inferSelect,
    ) => Promise<T>,
    authorization?: { actor: Principal; projectId: string },
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      const authorized = authorization
        ? await new ProjectsService(tx).getAuthorizedProject(
            authorization.actor,
            authorization.projectId,
          )
        : undefined;
      const [identity] = await tx
        .select({ projectId: schema.deployments.projectId })
        .from(schema.deployments)
        .where(eq(schema.deployments.id, id));
      if (authorization && (!identity || identity.projectId !== authorized?.id))
        throw new VibeEasyError("deployment.not_found");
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
    inspectionOnly = false,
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
      if (
        current.status === "succeeded" ||
        (current.status === "skipped" &&
          !["cancelled", "superseded"].includes(deployment.status))
      )
        return { result: "succeeded" as const };
      if (inspectionOnly) return { result: "failed" as const };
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
              !satisfied(steps.find((step) => step.key === prior)?.status),
          )
      )
        return { result: "failed" as const };
      if (current.status === "skipped") return { result: "succeeded" as const };
      if (current.status === "failed" && !current.retrySafe)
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
      // Exact immutable checkpoint applicability, before provider admission/attempts.
      if ((key === "database" || key === "migrate") && !checkpoint.snapshotId) {
        await tx
          .update(schema.deploymentSteps)
          .set({
            status: "skipped",
            retrySafe: false,
            errorCode: null,
            finishedAt: new Date(),
          })
          .where(
            and(
              eq(schema.deploymentSteps.deploymentId, id),
              eq(schema.deploymentSteps.key, key),
            ),
          );
        return { result: "succeeded" as const };
      }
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
          restartRequestedAt: null,
          restartConfirmedAt: null,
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
    const report = (cause: unknown, stage: string) => {
      // Diagnostic delivery is independent of PostgreSQL settlement and retries.
      try {
        this.captureFailure?.(cause, {
          project_id: formatProjectId(context.projectId),
          deployment_id: formatDeploymentId(id),
          phase: stage,
          attempt: admitted.attempt,
        });
      } catch {
        /* Capture cannot change the durable outcome. */
      }
    };
    const phase = this.phases[key];
    if (admitted.mode === "inspect") {
      let observation: "succeeded" | "retry_safe" | "unknown" = "unknown";
      try {
        observation = (await phase?.reconcile(context)) ?? "unknown";
      } catch (cause) {
        report(cause, `${key}.inspect`);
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
      report(error, key);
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
      } catch (settlement) {
        report(settlement, `${key}.settlement`);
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
      // Admitted KV route may be serving even after desired/cancel changes.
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
