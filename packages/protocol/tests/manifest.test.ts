import { describe, expect, it } from "vitest";
import {
  AppResourceSchema,
  CreateAppInputSchema,
  calculateManifestContextCost,
  DEFAULT_READ_LINES,
  getPublicContractManifest,
  InspectAppInputSchema,
  ListAppsInputSchema,
  MAX_READ_LINES,
  PUBLIC_CONTRACT_MANIFEST,
  WorkspaceCheckpointInputSchema,
  WorkspaceCheckpointResultSchema,
  type WorkspaceEditInput,
  WorkspaceEditInputSchema,
  WorkspaceEditResultSchema,
  WorkspaceEnsureResultSchema,
  WorkspaceExecInputSchema,
  WorkspaceExecResultSchema,
  WorkspaceListResultSchema,
  WorkspaceLogsResultSchema,
  WorkspaceProcessesResultSchema,
  WorkspaceReadInputSchema,
  WorkspaceStateSchema,
  WorkspaceTextSliceSchema,
  WorkspaceWriteInputSchema,
  WorkspaceWriteResultSchema,
} from "../src/index.js";

describe("Public contract manifest and schemas", () => {
  it("defines the complete set of 13 baseline tools with consequence and annotation metadata", () => {
    const manifest = getPublicContractManifest();
    expect(manifest.length).toBe(13);

    const toolNames = manifest.map((t) => t.name).sort();
    expect(toolNames).toEqual([
      "apps.create",
      "apps.inspect",
      "apps.list",
      "workspace.checkpoint",
      "workspace.edit",
      "workspace.ensure",
      "workspace.exec",
      "workspace.list",
      "workspace.logs",
      "workspace.processes",
      "workspace.read",
      "workspace.status",
      "workspace.write",
    ]);

    for (const tool of manifest) {
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.scope).toMatch(/^(apps|workspace):(read|write|exec)$/);
      expect([
        "READ",
        "DEVELOPMENT_WRITE",
        "DURABLE_DEVELOPMENT_WRITE",
        "PRODUCTION_WRITE",
        "LIFECYCLE_DESTRUCTIVE",
      ]).toContain(tool.consequence);
      expect(["safe", "durable_intent", "inspect_first", "never"]).toContain(
        tool.retry,
      );
      expect(typeof tool.bounded).toBe("boolean");
      expect(typeof tool.annotations.readOnlyHint).toBe("boolean");
      expect(typeof tool.annotations.destructiveHint).toBe("boolean");
      expect(typeof tool.annotations.idempotentHint).toBe("boolean");
      expect(typeof tool.annotations.openWorldHint).toBe("boolean");
      expect(tool.inputSchemaKeys.length).toBeGreaterThan(0);
      expect(tool.outputSchemaKeys.length).toBeGreaterThan(0);
    }
  });

  it("calculates deterministic context cost baseline", () => {
    const cost = calculateManifestContextCost();
    expect(cost.toolCount).toBe(13);
    expect(cost.totalCharacters).toBeGreaterThan(500);
    expect(cost.totalCharacters).toBeLessThan(4000);
    expect(cost.totalEstimatedTokens).toBeGreaterThan(100);
    expect(cost.totalEstimatedTokens).toBeLessThan(1000);
  });

  it("validates app schemas correctly", () => {
    expect(
      CreateAppInputSchema.safeParse({
        workspace_id: "wsp_12345",
        name: "My App",
        idempotency_key: "idem-1",
      }).success,
    ).toBe(true);

    // Invalid workspace_id prefix
    expect(
      CreateAppInputSchema.safeParse({
        workspace_id: "usr_12345",
        name: "My App",
        idempotency_key: "idem-1",
      }).success,
    ).toBe(false);

    // Invalid app name (too short)
    expect(
      CreateAppInputSchema.safeParse({
        workspace_id: "wsp_12345",
        name: "a",
        idempotency_key: "idem-1",
      }).success,
    ).toBe(false);

    // List apps query
    expect(
      ListAppsInputSchema.safeParse({ workspace_id: "wsp_012345" }).success,
    ).toBe(true);
    expect(
      ListAppsInputSchema.safeParse({ workspace_id: "invalid" }).success,
    ).toBe(false);

    // Inspect app
    expect(
      InspectAppInputSchema.safeParse({ app_id: "app_012345" }).success,
    ).toBe(true);
    expect(InspectAppInputSchema.safeParse({ app_id: "bad" }).success).toBe(
      false,
    );

    // App resource
    expect(
      AppResourceSchema.safeParse({
        id: "app_012345",
        object: "app",
        workspace_id: "wsp_012345",
        name: "My App",
        slug: "my-app",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).success,
    ).toBe(true);
  });

  it("validates workspace read bounded defaults and continuation range", () => {
    const defaultParsed = WorkspaceReadInputSchema.parse({
      app_id: "app_012345",
      path: "src/index.ts",
    });
    expect(defaultParsed.start_line).toBe(1);
    expect(defaultParsed.end_line).toBeUndefined();

    const rangeParsed = WorkspaceReadInputSchema.parse({
      app_id: "app_012345",
      path: "src/index.ts",
      start_line: 10,
      end_line: 50,
      limit: 100,
    });
    expect(rangeParsed.start_line).toBe(10);
    expect(rangeParsed.end_line).toBe(50);
    expect(rangeParsed.limit).toBe(100);

    // Reject end_line < start_line
    expect(
      WorkspaceReadInputSchema.safeParse({
        app_id: "app_012345",
        path: "src/index.ts",
        start_line: 50,
        end_line: 10,
      }).success,
    ).toBe(false);

    // Reject limit > MAX_READ_LINES
    expect(
      WorkspaceReadInputSchema.safeParse({
        app_id: "app_012345",
        path: "src/index.ts",
        limit: MAX_READ_LINES + 1,
      }).success,
    ).toBe(false);

    // Text slice
    expect(
      WorkspaceTextSliceSchema.safeParse({
        path: "src/index.ts",
        start_line: 1,
        end_line: 50,
        total_lines: 100,
        truncated: true,
        content: "const a = 1;",
      }).success,
    ).toBe(true);
  });

  it("validates workspace edit input and result schemas", () => {
    const validEdit: WorkspaceEditInput = {
      app_id: "app_012345",
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 2;",
      replace_all: false,
    };
    expect(WorkspaceEditInputSchema.safeParse(validEdit).success).toBe(true);

    // Default replace_all to false
    const parsedDefault = WorkspaceEditInputSchema.parse({
      app_id: "app_012345",
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 2;",
    });
    expect(parsedDefault.replace_all).toBe(false);

    // Empty old_text rejected
    expect(
      WorkspaceEditInputSchema.safeParse({
        app_id: "app_012345",
        path: "src/index.ts",
        old_text: "",
        new_text: "const a = 2;",
      }).success,
    ).toBe(false);

    // Empty new_text allowed (deletion)
    expect(
      WorkspaceEditInputSchema.safeParse({
        app_id: "app_012345",
        path: "src/index.ts",
        old_text: "const a = 1;",
        new_text: "",
      }).success,
    ).toBe(true);

    // Result schema validation
    expect(
      WorkspaceEditResultSchema.safeParse({
        path: "src/index.ts",
        replacements: 1,
        changed: true,
      }).success,
    ).toBe(true);
    expect(
      WorkspaceEditResultSchema.safeParse({
        path: "src/index.ts",
        replacements: 0,
        changed: false,
      }).success,
    ).toBe(true);
  });
});
