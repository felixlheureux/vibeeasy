// Node Vitest shim for the Durable Object base class; lease tests supply storage.
export class DurableObject {
  protected ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }
}
