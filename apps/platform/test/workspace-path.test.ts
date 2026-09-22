import { describe, expect, it } from "vitest";
import { resolveWorkspacePath } from "../src/sandbox/files.js";

describe("workspace file paths", () => {
  it("reports traversal and null bytes as safe validation errors", () => {
    expect(() => resolveWorkspacePath("../secret")).toThrowError(
      expect.objectContaining({ code: "request.validation_failed" }),
    );
    expect(() => resolveWorkspacePath("a\0b")).toThrowError(
      expect.objectContaining({ code: "request.validation_failed" }),
    );
  });
});
