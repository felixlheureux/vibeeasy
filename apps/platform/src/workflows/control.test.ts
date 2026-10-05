import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { WorkflowOperationSchema, workflowInstanceId } from "./control.js";

it("uses a bounded collision-free internal operation identity independent of payload version", () => {
  const uuid = newUuidV7();
  const deployment = workflowInstanceId("deployment", uuid);
  expect(deployment).toBe(`deployment-${uuid}`);
  expect(deployment.length).toBeLessThanOrEqual(100);
  expect(deployment).toMatch(/^[a-zA-Z0-9_][a-zA-Z0-9-_]*$/);
  expect(workflowInstanceId("project-purge", uuid)).not.toBe(deployment);
  expect(workflowInstanceId("deployment", newUuidV7())).not.toBe(deployment);
  for (const invalid of [
    `dep_${uuid}`,
    uuid.toUpperCase(),
    "customer-name",
    "a".repeat(101),
  ])
    expect(() => workflowInstanceId("deployment", invalid)).toThrow();
});

it("rejects arbitrary payload, noncanonical identity and version skew", () => {
  const operationId = newUuidV7();
  expect(WorkflowOperationSchema.parse({ operationId, version: 1 })).toEqual({
    operationId,
    version: 1,
  });
  for (const value of [
    { operationId, version: 2 },
    { operationId, version: 1, source: "untrusted" },
    { operationId: `prj_${operationId}`, version: 1 },
  ])
    expect(() => WorkflowOperationSchema.parse(value)).toThrow();
});
