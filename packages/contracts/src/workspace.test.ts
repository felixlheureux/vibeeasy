import { describe, expect, it } from "vitest";
import {
  WorkspaceEnsureResultSchema,
  WorkspaceStateSchema,
} from "./workspace.js";

describe("Project development workspace observations", () => {
  it.each(["ready", "cold", "stopped"])(
    "accepts current and older %s results and drops unknown ownership data",
    (status) => {
      const workspace = { status };
      for (const extra of [
        {},
        {
          workspace_id: "older-ownership-id",
          sandbox_id: "untrusted-runtime-id",
        },
      ]) {
        expect(
          WorkspaceStateSchema.parse({ workspace: { ...workspace, ...extra } }),
        ).toEqual({ workspace });
        expect(
          WorkspaceEnsureResultSchema.parse({
            workspace: { ...workspace, ...extra },
            preview_url: "https://preview.example/s/capability",
          }),
        ).toEqual({
          workspace,
          preview_url: "https://preview.example/s/capability",
        });
      }
    },
  );

  it("still requires a known status and an ensure preview URL", () => {
    for (const workspace of [{}, { status: "future" }, { status: 1 }]) {
      expect(WorkspaceStateSchema.safeParse({ workspace }).success).toBe(false);
      expect(
        WorkspaceEnsureResultSchema.safeParse({
          workspace,
          preview_url: "https://preview.example/s/capability",
        }).success,
      ).toBe(false);
    }
    expect(
      WorkspaceEnsureResultSchema.safeParse({ workspace: { status: "ready" } })
        .success,
    ).toBe(false);
  });
});

it("keeps readiness layers separate and rejects contradictory preview classifications", () => {
  const result = {
    workspace: { status: "ready" },
    development_process: { status: "running" },
    preview: { status: "unavailable", reason: "preview_route_unavailable" },
  };
  expect(WorkspaceStateSchema.parse(result)).toEqual(result);
  for (const preview of [
    { status: "available", reason: "application_unavailable" },
    { status: "unknown", reason: "none" },
    { status: "unavailable", reason: "provider_error" },
  ])
    expect(WorkspaceStateSchema.safeParse({ ...result, preview }).success).toBe(
      false,
    );
});
