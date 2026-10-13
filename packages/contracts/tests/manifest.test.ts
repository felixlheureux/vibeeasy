import { describe, expect, it } from "vitest";
import {
  ArchiveProjectInputSchema,
  ControlPanelCreateProjectInputSchema,
  calculateManifestContextCost,
  decodeProjectsCursor,
  EnableProjectDatabaseInputSchema,
  encodeProjectsCursor,
  escapeLikePattern,
  getPublicContractManifest,
  InspectProjectInputSchema,
  ListProjectsInputSchema,
  MAX_READ_LINES,
  ProjectCatalogInputSchema,
  ProjectCreationCatalogSchema,
  ProjectResourceSchema,
  RenameProjectInputSchema,
  ReopenProjectInputSchema,
  SearchProjectsInputSchema,
  type WorkspaceEditInput,
  WorkspaceEditInputSchema,
  WorkspaceEditResultSchema,
  WorkspaceReadInputSchema,
  WorkspaceTextSliceSchema,
} from "../src/index.js";

describe("Public contract manifest and schemas", () => {
  it("defines the complete set of 34 tools with consequence and annotation metadata", () => {
    const manifest = getPublicContractManifest();
    expect(manifest.length).toBe(34);

    const toolNames = manifest.map((t) => t.name).sort();
    expect(toolNames).toEqual([
      "browser.close",
      "browser.inspect",
      "browser.interact",
      "browser.open",
      "browser.screenshot",
      "code.definition",
      "code.diagnostics",
      "code.outline",
      "code.references",
      "deployments.cancel",
      "deployments.inspect",
      "deployments.list",
      "deployments.retry",
      "production.inspect",
      "projects.archive",
      "projects.catalog",
      "projects.create",
      "projects.database.enable",
      "projects.inspect",
      "projects.list",
      "projects.rename",
      "projects.reopen",
      "projects.search",
      "workspace.checkpoint",
      "workspace.edit",
      "workspace.ensure",
      "workspace.exec",
      "workspace.list",
      "workspace.logs",
      "workspace.processes",
      "workspace.read",
      "workspace.read_image",
      "workspace.status",
      "workspace.write",
    ]);

    for (const tool of manifest) {
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.scope).toMatch(/^(projects|workspace):(read|write|exec)$/);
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
      if (tool.name === "projects.catalog")
        expect(tool.inputSchemaKeys).toEqual([]);
      else expect(tool.inputSchemaKeys.length).toBeGreaterThan(0);
      expect(tool.outputSchemaKeys.length).toBeGreaterThan(0);
    }
  });

  it("calculates deterministic context cost baseline", () => {
    const cost = calculateManifestContextCost();
    expect(cost.toolCount).toBe(34);
    expect(cost.totalCharacters).toBeGreaterThan(500);
    expect(cost.totalCharacters).toBeLessThan(7650);
    expect(cost.totalEstimatedTokens).toBeGreaterThan(100);
    expect(cost.totalEstimatedTokens).toBeLessThan(1920);
  });

  it("accepts no catalog selectors or client billing authority and bounds safe availability output", () => {
    expect(ProjectCatalogInputSchema.parse({})).toEqual({});
    for (const input of [
      { workspace_id: "private" },
      { plan: "paid" },
      { approved: true },
      { template: "app" },
    ])
      expect(ProjectCatalogInputSchema.safeParse(input).success).toBe(false);
    const template = {
      key: "basic",
      name: "Basic",
      description: "Small tool",
      best_for: "Calculators",
      technical_details: "React",
      inclusion: "unknown",
      availability: { available: false, reason: "policy_unknown" },
      database: {
        supported: true,
        inclusion: "unknown",
        available: false,
        required: false,
        default_enabled: false,
      },
      accounts: {
        supported: false,
        inclusion: "included",
        available: false,
        required: false,
        default_enabled: false,
        public_signup_default: null,
      },
      coming_later: [],
    };
    expect(
      ProjectCreationCatalogSchema.parse({ templates: [template] }),
    ).toEqual({ templates: [template] });
    for (const invalid of [
      { templates: Array.from({ length: 5 }, () => template) },
      { templates: [{ ...template, source_ref: "private" }] },
      { templates: [{ ...template, inclusion: "paid" }] },
      {
        templates: [
          {
            ...template,
            availability: {
              available: false,
              reason: "billing_customer_private",
            },
          },
        ],
      },
      { templates: [{ ...template, best_for: "x".repeat(241) }] },
    ])
      expect(ProjectCreationCatalogSchema.safeParse(invalid).success).toBe(
        false,
      );
  });

  it("accepts only the Project selector for database enablement", () => {
    expect(
      EnableProjectDatabaseInputSchema.parse({ project_id: "prj_1" }),
    ).toEqual({ project_id: "prj_1" });
    for (const key of [
      "confirm",
      "approved",
      "database_id",
      "name",
      "options",
    ]) {
      expect(
        EnableProjectDatabaseInputSchema.safeParse({
          project_id: "prj_1",
          [key]: true,
        }).success,
      ).toBe(false);
    }
    expect(EnableProjectDatabaseInputSchema.safeParse({}).success).toBe(false);
  });

  it.each(["wsp_12345", "foreign", "", null, undefined])(
    "rejects retired creation selectors (%s) and unknown keys",
    (workspace_id) => {
      expect(
        ControlPanelCreateProjectInputSchema.safeParse({
          name: "My Project",
          template: "basic",
          database_enabled: false,
          workspace_id,
        }).success,
      ).toBe(false);
      expect(
        ControlPanelCreateProjectInputSchema.safeParse({
          name: "My Project",
          template: "basic",
          database_enabled: false,
          user_id: "other",
        }).success,
      ).toBe(false);
    },
  );

  it("validates dashboard admission and existing-Project schemas correctly", () => {
    expect(
      ControlPanelCreateProjectInputSchema.safeParse({
        name: "My Project",
        template: "basic",
        database_enabled: false,
      }).success,
    ).toBe(true);
    for (const input of [
      { name: "My Project" },
      {
        name: "My Project",
        template: "basic",
        database_enabled: false,
        idempotency_key: "retired",
      },
      {
        name: "My Project",
        template: "basic",
        database_enabled: false,
        workspace_id: "wsp_12345",
      },
      { name: "a", template: "basic", database_enabled: false },
    ])
      expect(
        ControlPanelCreateProjectInputSchema.safeParse(input).success,
      ).toBe(false);

    // Natural List projects query (no workspace_id)
    expect(ListProjectsInputSchema.safeParse({}).success).toBe(true);
    expect(
      ListProjectsInputSchema.safeParse({ limit: 10, cursor: "abc" }).success,
    ).toBe(true);
    expect(ListProjectsInputSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(ListProjectsInputSchema.safeParse({ limit: 101 }).success).toBe(
      false,
    );

    // Natural Search projects query
    expect(SearchProjectsInputSchema.safeParse({ query: "CRM" }).success).toBe(
      true,
    );
    expect(SearchProjectsInputSchema.safeParse({ query: "   " }).success).toBe(
      false,
    );
    expect(SearchProjectsInputSchema.safeParse({}).success).toBe(false);

    // Inspect project
    expect(
      InspectProjectInputSchema.safeParse({ project_id: "prj_012345" }).success,
    ).toBe(true);
    expect(
      InspectProjectInputSchema.safeParse({ project_id: "bad" }).success,
    ).toBe(false);
    expect(
      InspectProjectInputSchema.safeParse({ project_id: "app_012345" }).success,
    ).toBe(false);

    // Rename project
    expect(
      RenameProjectInputSchema.safeParse({
        project_id: "prj_012345",
        name: "Renamed Project",
      }).success,
    ).toBe(true);
    expect(
      RenameProjectInputSchema.safeParse({
        project_id: "prj_012345",
        name: "a",
      }).success,
    ).toBe(false);
    expect(
      RenameProjectInputSchema.safeParse({
        project_id: "invalid_id",
        name: "Renamed Project",
      }).success,
    ).toBe(false);

    // Archive project
    expect(
      ArchiveProjectInputSchema.safeParse({ project_id: "prj_012345" }).success,
    ).toBe(true);
    expect(
      ArchiveProjectInputSchema.safeParse({ project_id: "invalid_id" }).success,
    ).toBe(false);

    // Reopen project
    expect(
      ReopenProjectInputSchema.safeParse({ project_id: "prj_012345" }).success,
    ).toBe(true);
    expect(
      ReopenProjectInputSchema.safeParse({ project_id: "invalid_id" }).success,
    ).toBe(false);

    // Project resource - verifies no workspace_id required/exposed and last_activity_at required
    expect(
      ProjectResourceSchema.safeParse({
        database_enabled: true,
        id: "prj_012345",
        object: "project",
        name: "My Project",
        slug: "my-project",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        last_activity_at: new Date().toISOString(),
      }).success,
    ).toBe(true);
    expect(
      ProjectResourceSchema.safeParse({
        database_enabled: true,
        id: "prj_012345",
        object: "project",
        name: "My Project",
        slug: "my-project",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        last_activity_at: new Date().toISOString(),
        archived_at: new Date().toISOString(),
      }).success,
    ).toBe(true);
  });

  it("encodes and decodes keyset pagination cursors safely", () => {
    const payload = {
      v: 1 as const,
      w: "0191eb5d-0000-7000-8000-000000000001",
      t: Date.now(),
      id: "0191eb5d-0000-7000-8000-000000000002",
      q: "crm",
    };
    const cursor = encodeProjectsCursor(payload);
    expect(typeof cursor).toBe("string");
    expect(cursor.length).toBeLessThan(512);

    const decoded = decodeProjectsCursor(cursor);
    expect(decoded).toEqual(payload);

    // Rejects invalid cursors
    expect(decodeProjectsCursor("")).toBeNull();
    expect(decodeProjectsCursor("invalid-base64-###")).toBeNull();
    expect(decodeProjectsCursor("a".repeat(600))).toBeNull();
    // Tampered payload
    expect(
      decodeProjectsCursor(
        btoa(
          JSON.stringify({ v: 2, w: payload.w, t: payload.t, id: payload.id }),
        ),
      ),
    ).toBeNull();
  });

  it("escapes SQL LIKE pattern wildcards literally", () => {
    expect(escapeLikePattern("normal")).toBe("normal");
    expect(escapeLikePattern("100%")).toBe("100\\%");
    expect(escapeLikePattern("test_project")).toBe("test\\_project");
    expect(escapeLikePattern("slash\\test")).toBe("slash\\\\test");
    expect(escapeLikePattern("%_\\")).toBe("\\%\\_\\\\");
  });

  it("validates workspace read bounded defaults and continuation range", () => {
    const defaultParsed = WorkspaceReadInputSchema.parse({
      project_id: "prj_012345",
      path: "src/index.ts",
    });
    expect(defaultParsed.start_line).toBe(1);
    expect(defaultParsed.end_line).toBeUndefined();

    const rangeParsed = WorkspaceReadInputSchema.parse({
      project_id: "prj_012345",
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
        project_id: "prj_012345",
        path: "src/index.ts",
        start_line: 50,
        end_line: 10,
      }).success,
    ).toBe(false);

    // Reject limit > MAX_READ_LINES
    expect(
      WorkspaceReadInputSchema.safeParse({
        project_id: "prj_012345",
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
      project_id: "prj_012345",
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 2;",
      replace_all: false,
    };
    expect(WorkspaceEditInputSchema.safeParse(validEdit).success).toBe(true);

    // Default replace_all to false
    const parsedDefault = WorkspaceEditInputSchema.parse({
      project_id: "prj_012345",
      path: "src/index.ts",
      old_text: "const a = 1;",
      new_text: "const a = 2;",
    });
    expect(parsedDefault.replace_all).toBe(false);

    // Empty old_text rejected
    expect(
      WorkspaceEditInputSchema.safeParse({
        project_id: "prj_012345",
        path: "src/index.ts",
        old_text: "",
        new_text: "const a = 2;",
      }).success,
    ).toBe(false);

    // Empty new_text allowed (deletion)
    expect(
      WorkspaceEditInputSchema.safeParse({
        project_id: "prj_012345",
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

  it("enforces Task 65 tool contract invariants across manifest entries", () => {
    const manifest = getPublicContractManifest();

    expect(manifest.some((tool) => tool.name === "projects.create")).toBe(true);

    // 2. projects.* outputSchemaKeys do not expose workspace_id
    const projectTools = manifest.filter((t) => t.name.startsWith("projects."));
    for (const tool of projectTools) {
      expect(tool.outputSchemaKeys).not.toContain("workspace_id");
      expect(tool.outputSchemaKeys).not.toContain("repo_url");
      expect(tool.outputSchemaKeys).not.toContain("github");
    }

    // 3. workspace.edit is inspect_first, non-idempotent, bounded
    const editTool = manifest.find((t) => t.name === "workspace.edit");
    expect(editTool?.retry).toBe("inspect_first");
    expect(editTool?.annotations.idempotentHint).toBe(false);
    expect(editTool?.bounded).toBe(true);

    // 4. workspace.exec is inspect_first, non-idempotent, bounded
    const execTool = manifest.find((t) => t.name === "workspace.exec");
    expect(execTool?.retry).toBe("inspect_first");
    expect(execTool?.annotations.idempotentHint).toBe(false);
    expect(execTool?.bounded).toBe(true);

    // 5. bounded tools are truthfully declared
    const boundedToolNames = manifest
      .filter((t) => t.bounded)
      .map((t) => t.name)
      .sort();
    expect(boundedToolNames).toEqual([
      "browser.close",
      "browser.inspect",
      "browser.interact",
      "browser.open",
      "browser.screenshot",
      "code.definition",
      "code.diagnostics",
      "code.outline",
      "code.references",
      "deployments.cancel",
      "deployments.inspect",
      "deployments.list",
      "deployments.retry",
      "production.inspect",
      "projects.catalog",
      "projects.list",
      "projects.search",
      "workspace.edit",
      "workspace.exec",
      "workspace.list",
      "workspace.logs",
      "workspace.processes",
      "workspace.read",
      "workspace.read_image",
    ]);
  });
});
