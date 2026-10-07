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
    const expected = { ...resource, database_enabled };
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
