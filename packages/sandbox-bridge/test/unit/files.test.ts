import { describe, it, expect } from "vitest";
import { resolveWorkspacePath } from "../../src/sandbox/files.js";

describe("Filesystem path containment", () => {
  it("resolves valid relative paths inside /workspace/app", () => {
    expect(resolveWorkspacePath("src/App.tsx")).toBe("/workspace/app/src/App.tsx");
    expect(resolveWorkspacePath("./package.json")).toBe("/workspace/app/package.json");
    expect(resolveWorkspacePath("/index.html")).toBe("/workspace/app/index.html");
    expect(resolveWorkspacePath("")).toBe("/workspace/app");
  });

  it("denies path traversal outside /workspace/app", () => {
    expect(() => resolveWorkspacePath("../etc/passwd")).toThrow(/Path traversal denied/);
    expect(() => resolveWorkspacePath("src/../../secret.txt")).toThrow(/Path traversal denied/);
    expect(() => resolveWorkspacePath("../../..")).toThrow(/Path traversal denied/);
  });

  it("denies paths with null bytes", () => {
    expect(() => resolveWorkspacePath("src/foo\0bar.js")).toThrow(/contains null bytes/);
  });
});
