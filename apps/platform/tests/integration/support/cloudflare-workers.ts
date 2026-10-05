// Node PostgreSQL HTTP tests import the Worker entrypoint without invoking Durable Objects.
// Coordinator behavior is tested against the real binding in coordinator.runtime.test.ts.
export class DurableObject {
  protected ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }
}

export class WorkerEntrypoint<Env = unknown> {
  protected env: Env;

  constructor(_ctx: ExecutionContext, env: Env) {
    this.env = env;
  }
}

// Node transport tests load exports only; actual Workflow behavior uses workerd.
export class WorkflowEntrypoint<Env = unknown> extends WorkerEntrypoint<Env> {}

// Import-only shim; retry/error semantics are exercised in actual workerd Workflows.
export class NonRetryableError extends Error {}
