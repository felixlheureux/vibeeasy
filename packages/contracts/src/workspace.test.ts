import { expect, it } from "vitest";
import { formatProjectId } from "./ids.js";
import {
  WorkspaceEnsureInputSchema,
  WorkspaceEnsureResultSchema,
  WorkspaceStateSchema,
} from "./workspace.js";

it.each(["ready", "cold", "stopped", "unknown"])(
  "decodes truthful %s workspace/process evidence without navigation metadata",
  (status) => {
    for (const process of ["running", "not_running", "unknown"]) {
      const result = {
        workspace: { status },
        development_process: { status: process },
      };
      for (const schema of [WorkspaceEnsureResultSchema]) {
        expect(schema.parse(result)).toEqual(result);
        expect(
          schema.parse({
            ...result,
            workspace: { status, sandbox_id: "private" },
            preview: {},
            preview_start: {},
            preview_url: "https://private.invalid",
          }),
        ).toEqual(result);
        expect(schema.shape).not.toHaveProperty("preview");
        expect(schema.shape).not.toHaveProperty("preview_start");
      }
      const observed = {
        ...result,
        compute: { status: "available" },
        source: { status: "ready" },
        semantic_process: { status: "not_running" },
        command: { status: "idle" },
        observed_at: 123,
      };
      expect(WorkspaceStateSchema.parse(observed)).toEqual(observed);
      expect(WorkspaceStateSchema.safeParse(result).success).toBe(false);
      expect(WorkspaceStateSchema.shape).not.toHaveProperty("preview");
    }
  },
);
it("requires known source and process observations without an older-server fallback", () => {
  for (const schema of [WorkspaceStateSchema, WorkspaceEnsureResultSchema]) {
    for (const result of [
      { workspace: { status: "ready" } },
      {
        workspace: { status: "future" },
        development_process: { status: "running" },
      },
      {
        workspace: { status: "ready" },
        development_process: { status: "available" },
      },
      { workspace: {}, development_process: { status: "unknown" } },
    ])
      expect(schema.safeParse(result).success).toBe(false);
  }
});

it("defaults managed startup off and accepts only explicit Boolean intent", () => {
  const project_id = formatProjectId("019a1234-5678-7000-8000-000000000001");
  for (const input of [
    { project_id },
    { project_id, start_development_process: false },
  ])
    expect(WorkspaceEnsureInputSchema.parse(input)).toEqual({
      project_id,
      start_development_process: false,
    });
  expect(
    WorkspaceEnsureInputSchema.parse({
      project_id,
      start_development_process: true,
    }).start_development_process,
  ).toBe(true);
  for (const value of ["true", 1, null, []])
    expect(
      WorkspaceEnsureInputSchema.safeParse({
        project_id,
        start_development_process: value,
      }).success,
    ).toBe(false);
  expect(
    WorkspaceEnsureInputSchema.safeParse({ project_id, command: "pnpm dev" })
      .success,
  ).toBe(false);
});
