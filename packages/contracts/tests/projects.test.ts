import { expect, it } from "vitest";
import {
  ControlPanelCreateProjectInputSchema,
  CreateProjectInputSchema,
  MAX_PROJECT_CREATION_REQUEST_BYTES,
} from "../src/project-creation.js";
import {
  MAX_PROJECT_DESCRIPTION_LENGTH,
  ProjectResourceSchema,
  ProjectSummarySchema,
} from "../src/projects.js";

it("requires a boolean database capability and projects only public Project fields", () => {
  const resource = {
    id: "prj_fixture",
    object: "project",
    name: "Project",
    slug: "project",
    created_at: "2026-10-07T00:00:00.000Z",
    updated_at: "2026-10-07T00:00:00.000Z",
    last_activity_at: "2026-10-07T00:00:00.000Z",
  };
  for (const database_enabled of [true, false]) {
    const expected = {
      ...resource,
      database_enabled,
      development_state: "unknown",
    };
    const internal = {
      ...expected,
      database_enabled_at: "2026-10-07T00:00:00.000Z",
      database_id: "private-provider-id",
    };
    expect(ProjectResourceSchema.parse(internal)).toEqual(expected);
    expect(ProjectSummarySchema.parse(internal)).toEqual(expected);
  }
  const base = { ...resource, database_enabled: false };
  expect(
    ProjectResourceSchema.parse(base).checkpoint_available,
  ).toBeUndefined();
  for (const checkpoint_available of [true, false])
    expect(
      ProjectResourceSchema.parse({ ...base, checkpoint_available })
        .checkpoint_available,
    ).toBe(checkpoint_available);
  for (const checkpoint_available of [null, "true", 1])
    expect(
      ProjectResourceSchema.safeParse({ ...base, checkpoint_available })
        .success,
    ).toBe(false);
  for (const database_enabled of [undefined, null, "true", 1]) {
    expect(
      ProjectResourceSchema.safeParse({ ...resource, database_enabled })
        .success,
    ).toBe(false);
  }
});

it("parses missing history as unknown and rejects false development-history claims", () => {
  const resource = {
    id: "prj_fixture",
    object: "project",
    name: "Project",
    slug: "project",
    database_enabled: false,
    created_at: "2026-10-09T00:00:00.000Z",
    updated_at: "2026-10-09T00:00:00.000Z",
    last_activity_at: "2026-10-09T00:00:00.000Z",
  };
  expect(ProjectResourceSchema.parse(resource).development_state).toBe(
    "unknown",
  );
  for (const development_state of ["not_started", "started", "unknown"])
    expect(
      ProjectResourceSchema.parse({ ...resource, development_state })
        .development_state,
    ).toBe(development_state);
  for (const development_state of [null, "ready", true, ""])
    expect(
      ProjectResourceSchema.safeParse({ ...resource, development_state })
        .success,
    ).toBe(false);
});

it("shares bounded description validation and admits worst-case JSON framing", () => {
  const input = { name: "Project", template: "basic", database_enabled: false };
  const description = "\u0001".repeat(MAX_PROJECT_DESCRIPTION_LENGTH);
  expect(
    ControlPanelCreateProjectInputSchema.parse({ ...input, description })
      .description,
  ).toBe(description);
  expect(
    new TextEncoder().encode(JSON.stringify({ ...input, description }))
      .byteLength,
  ).toBeLessThan(MAX_PROJECT_CREATION_REQUEST_BYTES);
  expect(
    ControlPanelCreateProjectInputSchema.parse(input).description,
  ).toBeUndefined();
  for (const description of [
    42,
    null,
    "\u0000",
    "x".repeat(MAX_PROJECT_DESCRIPTION_LENGTH + 1),
  ])
    expect(
      ControlPanelCreateProjectInputSchema.safeParse({ ...input, description })
        .success,
    ).toBe(false);
});

it("shares strict creation semantics across dashboard and MCP without billing selectors", () => {
  expect(CreateProjectInputSchema).toBe(ControlPanelCreateProjectInputSchema);
  const input = {
    name: "New booking site",
    template: "app",
    database_enabled: true,
  };
  expect(CreateProjectInputSchema.parse(input)).toEqual(input);
  for (const field of [
    "workspace_id",
    "accounts_enabled",
    "paid",
    "plan",
    "approved",
    "idempotency_key",
    "template_sha",
    "provider_billing_id",
  ]) {
    expect(
      CreateProjectInputSchema.safeParse({ ...input, [field]: "forged" })
        .success,
    ).toBe(false);
  }
});
