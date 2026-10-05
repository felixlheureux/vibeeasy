import { WorkflowEntrypoint } from "cloudflare:workers";

// Provider-runtime fixture, no product phases or customer data.
export class WorkflowProof extends WorkflowEntrypoint {
  async run(event, step) {
    const first = await step.do("first", async () => crypto.randomUUID());
    const second = await step.do(
      "retry",
      {
        retries: { limit: 1, delay: "1 second", backoff: "constant" },
      },
      async (ctx) => {
        if (ctx.attempt === 1) throw new Error("controlled_retry");
        return { marker: crypto.randomUUID(), attempt: ctx.attempt };
      },
    );
    return { first, second, operationId: event.payload.operationId };
  }
}

export class WorkflowHold extends WorkflowEntrypoint {
  async run(_event, step) {
    await step.do("hold-admitted", async () => true);
    await step.waitForEvent("hold", { type: "release" });
  }
}

export default {
  fetch() {
    return new Response("Not Found", { status: 404 });
  },
};
