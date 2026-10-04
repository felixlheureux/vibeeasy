import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  STARTER_SOURCE_REF,
  STARTER_VERSION_ID,
  templateSource,
} from "./registry.js";

describe("immutable bundled template source", () => {
  it("binds starter v1 to its exact content and complete source manifest", () => {
    const { files } = templateSource(STARTER_VERSION_ID, STARTER_SOURCE_REF);
    expect(
      `starter/1/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(STARTER_SOURCE_REF);
    expect(Object.keys(files)).toContain(".gitignore");
    expect(Object.keys(files)).toContain("pnpm-lock.yaml");
    expect(Object.keys(files)).toContain("migrations/meta/_journal.json");
    for (const path of Object.keys(files))
      expect(path).toMatch(
        /^(?!\/|.*(?:^|\/)\.\.(?:\/|$)|\.git\/)[a-zA-Z0-9_./-]+$/,
      );
  });
  it("fails closed for unknown versions or a descriptor/version mismatch", () => {
    for (const [id, ref] of [
      ["missing", STARTER_SOURCE_REF],
      [STARTER_VERSION_ID, "missing"],
      [STARTER_VERSION_ID, null],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
});
