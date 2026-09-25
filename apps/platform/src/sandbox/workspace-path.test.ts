import { describe, expect, it } from "vitest";
import { resolveWorkspacePath } from "./files.js";

describe("workspace file paths", () => {
  it("roots project source under the canonical project directory", () => {
    expect(resolveWorkspacePath("")).toBe("/workspace/project");
    expect(resolveWorkspacePath("src/index.ts")).toBe(
      "/workspace/project/src/index.ts",
    );
  });

  it("reports traversal and null bytes as safe validation errors", () => {
    expect(() => resolveWorkspacePath("../secret")).toThrowError(
      expect.objectContaining({ code: "request.validation_failed" }),
    );
    expect(() => resolveWorkspacePath("a\0b")).toThrowError(
      expect.objectContaining({ code: "request.validation_failed" }),
    );
  });
});
