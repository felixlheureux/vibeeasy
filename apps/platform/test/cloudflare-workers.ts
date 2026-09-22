// Node PostgreSQL HTTP tests import the Worker entrypoint without invoking Durable Objects.
// Coordinator behavior is tested against the real binding in coordinator.runtime.test.ts.
export class DurableObject {
  protected ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }
}
