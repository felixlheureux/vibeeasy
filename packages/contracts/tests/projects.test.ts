import { expect, it } from "vitest";
import {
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
