import { describe, it, expect } from "vitest";
import {
  resolveWorkspacePath,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "../../src/sandbox/files.js";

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

  it("roundtrips binary non-text content safely", async () => {
    let storedContent = "";
    const mockSandbox = {
      mkdir: async () => {},
      writeFile: async (_path: string, content: string) => {
        storedContent = content;
      },
      readFile: async (_path: string) => {
        return { content: storedContent };
      },
    };

    const originalBytes = new Uint8Array([0x00, 0xff, 0x80, 0x7f, 0x12, 0x34, 0xaa, 0x55]);
    await writeWorkspaceFile(mockSandbox as any, "binary.dat", originalBytes);

    const readBytes = await readWorkspaceFile(mockSandbox as any, "binary.dat");
    expect(readBytes).toEqual(originalBytes);
  });
});
