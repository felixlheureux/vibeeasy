import { runInNewContext } from "node:vm";
import { MAX_LIST_BYTES, MAX_LIST_ENTRIES } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { LIST_DIRECTORY_SCRIPT } from "./directory-list-script.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";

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

// Execute the exact container producer with a narrow synchronous filesystem fake.
// Iterator/read counts prove that omitted subtrees and overflow are never scanned.
function enumerate(
  names: string[],
  maxEntries = MAX_LIST_ENTRIES,
  maxBytes = MAX_LIST_BYTES,
  relative = "",
) {
  let index = 0;
  let stdout = "";
  let stderr = "";
  const closeSync = vi.fn();
  const fs = {
    constants: { O_RDONLY: 0, O_DIRECTORY: 1, O_NOFOLLOW: 2 },
    openSync: vi.fn(() => 10),
    closeSync,
    opendirSync: vi.fn(() => ({
      readSync: vi.fn(() =>
        index < names.length ? { name: names[index++] } : null,
      ),
      closeSync,
    })),
    lstatSync: vi.fn((path: string) => ({
      isDirectory: () => path.endsWith("/node_modules"),
      size: 1,
    })),
  };
  const process = {
    argv: [
      "node",
      "/workspace/project",
      relative,
      String(maxEntries),
      String(maxBytes),
    ],
    stdout: {
      write: (s: string) => {
        stdout += s;
      },
    },
    stderr: {
      write: (s: string) => {
        stderr += s;
      },
    },
    exitCode: 0,
  };
  runInNewContext(LIST_DIRECTORY_SCRIPT, {
    require: () => fs,
    process,
    Buffer,
  });
  return { result: JSON.parse(stdout), stdout, stderr, fs, index };
}

describe("bounded shallow directory producer", () => {
  it("returns root directories without descending into installed dependencies, hidden entries included", () => {
    const output = enumerate(["node_modules", ".git", "package.json", "src"]);
    expect(output.result.truncated).toBe(false);
    expect(output.result.files).toHaveLength(4);
    expect(output.result.files[0]).toMatchObject({
      path: "node_modules",
      is_dir: true,
    });
    expect(output.fs.opendirSync).toHaveBeenCalledTimes(1);
    expect(output.fs.opendirSync).toHaveBeenCalledWith("/proc/self/fd/10", {
      bufferSize: 1,
      encoding: "utf8",
    });
    expect(output.fs.openSync).toHaveBeenCalledTimes(1);
  });

  it("preserves nested paths, spaces, Unicode and JSON escaping", () => {
    const names = [" hello 世界.ts ", 'quote"\\.ts', "line\n.ts"];
    const output = enumerate(
      names,
      MAX_LIST_ENTRIES,
      MAX_LIST_BYTES,
      "src/ spaced ",
    );
    expect(output.result.files.map((f: { path: string }) => f.path)).toEqual(
      names.map((name) => `src/ spaced /${name}`),
    );
    expect(output.fs.openSync).toHaveBeenCalledTimes(3);
    expect(output.fs.openSync).toHaveBeenLastCalledWith(
      "/proc/self/fd/10/ spaced ",
      3,
    );
  });

  it("distinguishes empty, exact entry budget and overflow with one lookahead", () => {
    expect(enumerate([]).result).toEqual({ files: [], truncated: false });
    expect(enumerate(["a", "b"], 2).result.truncated).toBe(false);
    const capped = enumerate(["a", "b", "c", "d"], 2);
    expect(capped.result.files).toHaveLength(2);
    expect(capped.result.truncated).toBe(true);
    expect(capped.index).toBe(3);
    expect(capped.fs.lstatSync).toHaveBeenCalledTimes(2);
  });

  it("includes UTF-8 and JSON overhead at the exact byte bound", () => {
    const names = ['世"\n'.repeat(40), "second"];
    const complete = enumerate(names.slice(0, 1));
    const bytes = Buffer.byteLength(complete.stdout);
    expect(enumerate(names.slice(0, 1), 200, bytes).result.truncated).toBe(
      false,
    );
    const capped = enumerate(names, 200, bytes);
    expect(capped.result.files).toHaveLength(1);
    expect(capped.result.truncated).toBe(true);
    expect(Buffer.byteLength(capped.stdout)).toBeLessThanOrEqual(bytes);
    expect(enumerate(names, 200, bytes - 1).result).toEqual({
      files: [],
      truncated: true,
    });
  });
});

describe("directory adapter outcome", () => {
  function sandbox(stdout: string, overrides = {}) {
    return {
      exec: vi.fn(async () => ({
        output: vi.fn(async () => ({
          stdout,
          stderr: "",
          exitCode: 0,
          ...overrides,
        })),
      })),
    };
  }
  it("uses argv with producing budgets and preserves returned path fidelity for read", async () => {
    const fixture = sandbox(
      JSON.stringify({
        files: [{ path: "src/ hello.ts ", is_dir: false, size: 1 }],
        truncated: true,
      }),
    );
    const result = await listWorkspaceFiles(fixture as never, "src");
    expect(result.truncated).toBe(true);
    const readFile = vi.fn().mockResolvedValue({ content: btoa("content") });
    await readWorkspaceFile(
      { readFile } as never,
      result.files[0]?.path ?? "missing",
    );
    expect(readFile).toHaveBeenCalledWith("/workspace/project/src/ hello.ts ", {
      encoding: "base64",
    });

    const argv = fixture.exec.mock.calls[0] as unknown as [string[]];
    expect(argv[0].slice(3)).toEqual([
      "/workspace/project",
      "src",
      String(MAX_LIST_ENTRIES),
      String(MAX_LIST_BYTES),
    ]);
  });
  it.each([{ exitCode: 3 }, { timedOut: true }, { truncated: true }, {}])(
    "fails closed on provider failure or malformed output: %j",
    async (overrides) => {
      await expect(
        listWorkspaceFiles(sandbox("invalid", overrides) as never),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
    },
  );
  it("rejects malformed/escaping paths before provider access", async () => {
    const fixture = sandbox("{}");
    for (const path of ["../outside", "src/../../outside", "bad\0path"]) {
      await expect(
        listWorkspaceFiles(fixture as never, path),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
    }
    expect(fixture.exec).not.toHaveBeenCalled();
  });
});
