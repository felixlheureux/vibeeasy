import { describe, expect, it } from "vitest";
import {
  DeploymentIdSchema,
  DeploymentResourceSchema,
  DeploymentsListResultSchema,
  decodeDeploymentsCursor,
  encodeDeploymentsCursor,
  formatDeploymentId,
  formatProjectId,
  InspectDeploymentInputSchema,
  ListDeploymentsInputSchema,
  newUuidV7,
} from "../src/index.js";

describe("deployment observation contracts", () => {
  const project = formatProjectId(newUuidV7()),
    deployment = formatDeploymentId(newUuidV7());
  it("requires canonical public Project/deployment selectors and bounds history before execution", () => {
    expect(
      InspectDeploymentInputSchema.parse({
        project_id: project,
        deployment_id: deployment,
      }),
    ).toEqual({ project_id: project, deployment_id: deployment });
    for (const id of [
      newUuidV7(),
      project,
      deployment.toUpperCase(),
      "dep_123",
    ])
      expect(DeploymentIdSchema.safeParse(id).success).toBe(false);
    for (const limit of [0, 101, 1.5, Infinity])
      expect(
        ListDeploymentsInputSchema.safeParse({ project_id: project, limit })
          .success,
      ).toBe(false);
    expect(
      ListDeploymentsInputSchema.safeParse({
        project_id: project,
        cursor: "a".repeat(513),
      }).success,
    ).toBe(false);
    expect(
      ListDeploymentsInputSchema.safeParse({
        project_id: project,
        source_checkpoint_id: "private",
      }).success,
    ).toBe(false);
  });
  it("retains exact microsecond seek identity and rejects malformed/versioned/internal cursors", () => {
    const cursor = {
      v: 1 as const,
      project_id: project,
      id: deployment,
      created_at: "2026-10-05T12:34:56.123456Z",
    };
    expect(decodeDeploymentsCursor(encodeDeploymentsCursor(cursor))).toEqual(
      cursor,
    );
    for (const raw of [
      "",
      "bad",
      "a".repeat(513),
      btoa(JSON.stringify({ ...cursor, v: 2 })),
      btoa(JSON.stringify({ ...cursor, id: newUuidV7() })),
    ])
      expect(decodeDeploymentsCursor(raw)).toBeNull();
  });
  it("requires the fixed step count, public states and canonical bounded list resources", () => {
    const row = {
      id: deployment,
      object: "deployment",
      project_id: project,
      status: "queued",
      current: false,
      desired: true,
      created_at: "2026-10-05T12:34:56.123Z",
      started_at: null,
      finished_at: null,
      cancel_requested_at: null,
      error: null,
      steps: [
        "build",
        "database",
        "migrate",
        "publish",
        "health",
        "activate",
      ].map((key) => ({
        key,
        status: "pending",
        started_at: null,
        finished_at: null,
        error: null,
      })),
    };
    expect(DeploymentResourceSchema.safeParse(row).success).toBe(true);
    for (const value of [
      { ...row, status: "building" },
      { ...row, worker_name: "private" },
      { ...row, error: { code: "raw.provider", retry: "safe" } },
      { ...row, steps: [] },
    ])
      expect(DeploymentResourceSchema.safeParse(value).success).toBe(false);
    expect(
      DeploymentsListResultSchema.safeParse({
        deployments: Array(101).fill(row),
        has_more: true,
        next_cursor: null,
      }).success,
    ).toBe(false);
  });
});
