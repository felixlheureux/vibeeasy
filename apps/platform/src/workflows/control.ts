import { z } from "zod";
import { VibeEasyError } from "../errors.js";

/** Immutable internal identity only; no customer data or provider coordinates. */
export const WorkflowOperationSchema = z.strictObject({
  operationId: z.uuid().regex(/^[0-9a-f-]+$/),
  version: z.literal(1),
});
export type WorkflowOperation = z.infer<typeof WorkflowOperationSchema>;

const OperationKindSchema = z.enum(["deployment", "project-purge"]);
export type WorkflowOperationKind = z.infer<typeof OperationKindSchema>;

/** Version is payload compatibility, not permission to create another instance. */
export function workflowInstanceId(
  kind: WorkflowOperationKind,
  operationId: string,
): string {
  OperationKindSchema.parse(kind);
  WorkflowOperationSchema.shape.operationId.parse(operationId);
  return `${kind}-${operationId}`;
}

const RestartStepSchema = z.strictObject({
  name: z.string().min(1).max(256),
  count: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  type: z.enum(["do", "sleep", "waitForEvent"]).optional(),
});
export type WorkflowRestartStep = z.infer<typeof RestartStepSchema>;
export type WorkflowExecutionStatus = InstanceStatus["status"];

/** Cloudflare control only. The caller owns domain eligibility and durable intent. */
export class WorkflowControl {
  constructor(
    private readonly binding: Pick<
      Workflow<WorkflowOperation>,
      "create" | "get"
    >,
    private readonly kind: WorkflowOperationKind,
  ) {
    OperationKindSchema.parse(kind);
  }

  /** Call only after committing and freshly checking an eligible domain row.
   * Retention can free an ID; this helper cannot authorize recreation of finished work.
   */
  async start(operation: WorkflowOperation): Promise<{
    instanceId: string;
    disposition: "created" | "existing";
  }> {
    const params = WorkflowOperationSchema.parse(operation);
    const id = workflowInstanceId(this.kind, params.operationId);
    try {
      await this.binding.create({ id, params });
      return { instanceId: id, disposition: "created" };
    } catch (createError) {
      // Duplicate ID and lost create response share exact-identity inspection.
      // Never classify by provider message or issue a second create here.
      try {
        await this.binding.get(id);
        return { instanceId: id, disposition: "existing" };
      } catch (getError) {
        throw controlError(
          "create",
          new AggregateError([createError, getError]),
        );
      }
    }
  }

  async status(operationId: string): Promise<WorkflowExecutionStatus> {
    const id = workflowInstanceId(this.kind, operationId);
    try {
      return (await (await this.binding.get(id)).status()).status;
    } catch (cause) {
      // Missing/expired and transient failures cannot establish domain failure.
      throw controlError("status", cause);
    }
  }

  async restartFrom(
    operationId: string,
    step: WorkflowRestartStep,
  ): Promise<void> {
    const id = workflowInstanceId(this.kind, operationId);
    const from = RestartStepSchema.parse(step);
    try {
      await (await this.binding.get(id)).restart({ from });
    } catch (cause) {
      // An invalid/missing historical step fails closed; a lost response needs
      // inspection. Do not fall back to restarting from the beginning.
      throw controlError("restart", cause);
    }
  }

  /** Execution evidence only. Does not cancel domain intent or roll back effects. */
  async terminate(operationId: string): Promise<WorkflowExecutionStatus> {
    const id = workflowInstanceId(this.kind, operationId);
    try {
      const instance = await this.binding.get(id);
      try {
        await instance.terminate();
      } catch (terminateError) {
        // Completion/termination may race the control call or its response.
        let status: WorkflowExecutionStatus;
        try {
          status = (await instance.status()).status;
        } catch (observation) {
          throw new AggregateError(
            [terminateError, observation],
            "Workflow termination and status inspection failed",
            { cause: terminateError },
          );
        }
        if (!["complete", "errored", "terminated"].includes(status))
          throw terminateError;
        return status;
      }
      return (await instance.status()).status;
    } catch (cause) {
      throw controlError("terminate", cause);
    }
  }
}

function controlError(
  operation: "create" | "status" | "restart" | "terminate",
  cause: unknown,
): VibeEasyError {
  return new VibeEasyError("internal.unexpected", {
    cause,
    diagnostic: {
      provider: "cloudflare_workflows",
      provider_operation: operation,
      reconciliation_status: "inspect_first",
    },
  });
}
