import { introspectWorkflowInstance } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { publicError } from "../../src/errors.js";
import {
  WorkflowControl,
  type WorkflowOperation,
  workflowInstanceId,
} from "../../src/workflows/control.js";

// These bindings exist only in the runtime test configuration.
const bindings = env as typeof env & {
  WORKFLOW_PROOF: Workflow<WorkflowOperation>;
  WORKFLOW_HOLD: Workflow<WorkflowOperation>;
};
const operation = (): WorkflowOperation => ({
  operationId: newUuidV7(),
  version: 1,
});

it("the configured deployment entrypoint fails closed without durable domain state", async () => {
  const op = operation();
  const id = workflowInstanceId("deployment", op.operationId);
  await using proof = await introspectWorkflowInstance(
    env.DEPLOYMENT_WORKFLOW,
    id,
  );
  try {
    await new WorkflowControl(env.DEPLOYMENT_WORKFLOW, "deployment").start(op);
    await proof.waitForStatus("errored");
    expect(await proof.getError()).toMatchObject({
      // The pinned runtime masks a step's NonRetryableError at instance status.
      message:
        "The execution of the Workflow instance was terminated, as a step threw an NonRetryableError and it was not handled",
    });
  } finally {
    await (await env.DEPLOYMENT_WORKFLOW.get(id)).delete();
  }
});

it("the configured receiver rejects payload skew and mismatched identity with fixed safe errors", async () => {
  const binding: Workflow<unknown> = env.DEPLOYMENT_WORKFLOW;
  for (const scenario of ["extra", "version", "identity"] as const) {
    const op = operation();
    const id = workflowInstanceId(
      "deployment",
      scenario === "identity" ? newUuidV7() : op.operationId,
    );
    const params =
      scenario === "extra"
        ? { ...op, source: "customer-data" }
        : scenario === "version"
          ? { ...op, version: 2 }
          : op;
    await using proof = await introspectWorkflowInstance(binding, id);
    try {
      await binding.create({ id, params });
      await proof.waitForStatus("errored");
      expect(await proof.getError()).toMatchObject({
        message: "workflow_operation_identity_invalid",
      });
    } finally {
      await (await binding.get(id)).delete();
    }
  }
});

it("concurrent and retained duplicate starts converge on one actual Workflow with real retry", async () => {
  const op = operation();
  const binding = bindings.WORKFLOW_PROOF;
  const control = new WorkflowControl(binding, "deployment");
  const id = workflowInstanceId("deployment", op.operationId);
  await using proof = await introspectWorkflowInstance(binding, id);
  try {
    const starts = await Promise.all([control.start(op), control.start(op)]);
    expect(starts.map((s) => s.instanceId)).toEqual([id, id]);
    expect(starts.map((s) => s.disposition).sort()).toEqual([
      "created",
      "existing",
    ]);
    await proof.waitForStatus("complete");
    expect(await proof.getOutput()).toMatchObject({
      operationId: op.operationId,
      second: { attempt: 2 },
    });
    const before = await proof.getOutput();
    expect(await control.start(op)).toEqual({
      instanceId: id,
      disposition: "existing",
    });
    expect(await proof.getOutput()).toEqual(before);
    expect(await control.status(op.operationId)).toBe("complete");
    expect(await control.terminate(op.operationId)).toBe("complete");
  } finally {
    await (await binding.get(id)).delete();
  }
});

it("a lost real create response is inspected without a second create", async () => {
  const op = operation();
  const binding = bindings.WORKFLOW_PROOF;
  const id = workflowInstanceId("deployment", op.operationId);
  let creates = 0;
  const control = new WorkflowControl(
    {
      create: async (options) => {
        creates++;
        await binding.create(options);
        throw new Error("controlled_lost_response");
      },
      get: (instanceId) => binding.get(instanceId),
    },
    "deployment",
  );
  await using proof = await introspectWorkflowInstance(binding, id);
  try {
    expect(await control.start(op)).toEqual({
      instanceId: id,
      disposition: "existing",
    });
    expect(creates).toBe(1);
    await proof.waitForStatus("complete");
    expect(await proof.getOutput()).toMatchObject({
      operationId: op.operationId,
    });
  } finally {
    await (await binding.get(id)).delete();
  }
});

it("restart reuses the prior real step result and reruns only the selected suffix", async () => {
  const op = operation();
  const binding = bindings.WORKFLOW_PROOF;
  const control = new WorkflowControl(binding, "deployment");
  const id = workflowInstanceId("deployment", op.operationId);
  await using proof = await introspectWorkflowInstance(binding, id);
  try {
    await control.start(op);
    await proof.waitForStatus("complete");
    const before = (await proof.getOutput()) as {
      first: string;
      second: { marker: string };
    };
    await expect(
      control.restartFrom(op.operationId, { name: "missing" }),
    ).rejects.toMatchObject({ code: "internal.unexpected" });
    expect(await proof.getOutput()).toEqual(before);
    await control.restartFrom(op.operationId, {
      name: "retry",
      count: 1,
      type: "do",
    });
    await proof.waitForStatus("complete");
    const after = (await proof.getOutput()) as typeof before;
    expect(after.first).toBe(before.first);
    expect(after.second.marker).not.toBe(before.second.marker);
  } finally {
    await (await binding.get(id)).delete();
  }
});

it("lost create plus lookup outage stays inspect-first while the exact real instance survives", async () => {
  const op = operation();
  const binding = bindings.WORKFLOW_PROOF;
  const id = workflowInstanceId("deployment", op.operationId);
  let creates = 0;
  const failure = new WorkflowControl(
    {
      create: async (options) => {
        creates++;
        await binding.create(options);
        throw new Error("controlled_lost_response");
      },
      get: async () => {
        throw new Error("controlled_lookup_outage");
      },
    },
    "deployment",
  );
  await using proof = await introspectWorkflowInstance(binding, id);
  try {
    await expect(failure.start(op)).rejects.toMatchObject({
      code: "internal.unexpected",
    });
    expect(creates).toBe(1);
    await proof.waitForStatus("complete");
    const output = await proof.getOutput();
    expect(await new WorkflowControl(binding, "deployment").start(op)).toEqual({
      instanceId: id,
      disposition: "existing",
    });
    expect(await proof.getOutput()).toEqual(output);
    await expect(failure.status(op.operationId)).rejects.toMatchObject({
      code: "internal.unexpected",
    });
  } finally {
    await (await binding.get(id)).delete();
  }
});

it("termination and lost termination response converge on execution evidence", async () => {
  const op = operation();
  const binding = bindings.WORKFLOW_HOLD;
  const id = workflowInstanceId("project-purge", op.operationId);
  const control = new WorkflowControl(binding, "project-purge");
  await using proof = await introspectWorkflowInstance(binding, id);
  try {
    await control.start(op);
    // Pinned Miniflare keeps waitForEvent instances running, unlike cloud
    // hibernation. Observe actual admission rather than an unsupported status.
    expect(await proof.waitForStepResult({ name: "hold-admitted" })).toBe(true);
    const unresolved = new WorkflowControl(
      {
        create: (opts) => binding.create(opts),
        get: async (key) => {
          const real = await binding.get(key);
          return new Proxy(real, {
            get(target, property) {
              if (property === "terminate")
                return async () => {
                  throw new Error("controlled_control_outage");
                };
              const value = Reflect.get(target, property);
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
        },
      },
      "project-purge",
    );
    await expect(unresolved.terminate(op.operationId)).rejects.toMatchObject({
      code: "internal.unexpected",
    });
    expect(await control.status(op.operationId)).toBe("running");
    const lost = new WorkflowControl(
      {
        create: (opts) => binding.create(opts),
        get: async (instanceId) => {
          const real = await binding.get(instanceId);
          // Inject loss after the real terminal provider effect, retaining all other APIs.
          return new Proxy(real, {
            get(target, property) {
              if (property === "terminate")
                return async () => {
                  await target.terminate();
                  throw new Error("controlled_lost_termination");
                };
              const value = Reflect.get(target, property);
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
        },
      },
      "project-purge",
    );
    expect(await lost.terminate(op.operationId)).toBe("terminated");
    expect(await control.terminate(op.operationId)).toBe("terminated");
  } finally {
    await (await binding.get(id)).delete();
  }
});

it("unavailable or deleted execution state cannot become fabricated product failure or a new instance", async () => {
  const op = operation();
  const binding = bindings.WORKFLOW_PROOF;
  const control = new WorkflowControl(binding, "deployment");
  const id = workflowInstanceId("deployment", op.operationId);
  await using proof = await introspectWorkflowInstance(binding, id);
  try {
    await control.start(op);
    await proof.waitForStatus("complete");
  } finally {
    await (await binding.get(id)).delete();
  }
  await expect(control.status(op.operationId)).rejects.toMatchObject({
    code: "internal.unexpected",
  });
  await expect(binding.get(id)).rejects.toThrow();
  // Deleted state simulates absence after retention, not passage of provider retention time.
  const failure = new WorkflowControl(
    {
      create: async () => {
        throw new Error("secret-provider-payload");
      },
      get: (key) => binding.get(key),
    },
    "deployment",
  );
  try {
    await failure.start(op);
    throw new Error("expected failure");
  } catch (error) {
    expect(publicError(error)).toMatchObject({
      code: "internal.unexpected",
      retry: "inspect_first",
    });
    expect(JSON.stringify(publicError(error))).not.toContain(
      "secret-provider-payload",
    );
  }
  await expect(binding.get(id)).rejects.toThrow();
});
