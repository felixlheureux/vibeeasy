import { describe, expect, it, vi } from "vitest";
import { writeWorkspaceFile } from "../src/sandbox/files.js";

describe("write inspect-and-converge and dependency invalidation", () => {
  it("converges without writing if existing content matches byte-for-byte", async () => {
    const desired = new TextEncoder().encode("Hello World");
    const desiredB64 = btoa("Hello World");

    const mockSandbox = {
      readFile: vi.fn().mockResolvedValue({ content: desiredB64 }),
      writeFile: vi.fn().mockResolvedValue({}),
      mkdir: vi.fn().mockResolvedValue({}),
      deleteFile: vi.fn().mockResolvedValue({}),
    };

    await writeWorkspaceFile(mockSandbox as never, "hello.txt", desired);

    expect(mockSandbox.readFile).toHaveBeenCalledTimes(1);
    expect(mockSandbox.writeFile).not.toHaveBeenCalled();
    expect(mockSandbox.deleteFile).not.toHaveBeenCalled();
  });

  it("writes file when existing content differs", async () => {
    const existingB64 = btoa("Old Content");
    const desired = new TextEncoder().encode("New Content");

    const mockSandbox = {
      readFile: vi.fn().mockResolvedValue({ content: existingB64 }),
      writeFile: vi.fn().mockResolvedValue({}),
      mkdir: vi.fn().mockResolvedValue({}),
      deleteFile: vi.fn().mockResolvedValue({}),
    };

    await writeWorkspaceFile(mockSandbox as never, "hello.txt", desired);

    expect(mockSandbox.readFile).toHaveBeenCalledTimes(1);
    expect(mockSandbox.writeFile).toHaveBeenCalledTimes(1);
  });

  it("invalidates prepared marker when package.json is written", async () => {
    const desired = new TextEncoder().encode('{"name": "new-app"}');

    const mockSandbox = {
      readFile: vi.fn().mockRejectedValue(new Error("File not found")),
      writeFile: vi.fn().mockResolvedValue({}),
      mkdir: vi.fn().mockResolvedValue({}),
      deleteFile: vi.fn().mockResolvedValue({}),
    };

    await writeWorkspaceFile(mockSandbox as never, "package.json", desired);

    expect(mockSandbox.writeFile).toHaveBeenCalledTimes(1);
    expect(mockSandbox.deleteFile).toHaveBeenCalledWith(
      "/workspace/.vibeeasy-prepared.json",
    );
  });

  it("does not delete prepared marker when non-dependency file is written", async () => {
    const desired = new TextEncoder().encode("console.log('hi');");

    const mockSandbox = {
      readFile: vi.fn().mockRejectedValue(new Error("File not found")),
      writeFile: vi.fn().mockResolvedValue({}),
      mkdir: vi.fn().mockResolvedValue({}),
      deleteFile: vi.fn().mockResolvedValue({}),
    };

    await writeWorkspaceFile(mockSandbox as never, "src/index.ts", desired);

    expect(mockSandbox.writeFile).toHaveBeenCalledTimes(1);
    expect(mockSandbox.deleteFile).not.toHaveBeenCalled();
  });
});
