import { runInNewContext } from "node:vm";
import { MAX_LIST_BYTES, MAX_LIST_ENTRIES } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { LIST_DIRECTORY_SCRIPT } from "./directory-list-script.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";

describe("native source write convergence", () => {
  it("does not rewrite matching bytes", async () => {
    const desired = new TextEncoder().encode("desired");
    const fixture = {
      readSource: vi.fn(async () => desired),
      writeSource: vi.fn(),
      readFile: vi.fn(async () =>
        new TextEncoder().encode(
          JSON.stringify({
            dependencies: true,
            local_d1_fingerprint: "retained",
          }),
        ),
      ),
      writeFile: vi.fn(),
    };
    await writeWorkspaceFile(fixture as never, "hello.txt", desired);
    expect(fixture.writeSource).not.toHaveBeenCalled();
    expect(fixture.writeFile).not.toHaveBeenCalled();
  });
  it.each([null, new Uint8Array([1])])(
    "replaces absent or changed source and invalidates dependency preparation: %j",
    async (existing) => {
      const fixture = {
        readSource: vi.fn(async () => existing),
        writeSource: vi.fn(),
        readFile: vi.fn(async () =>
          new TextEncoder().encode(
            JSON.stringify({
              dependencies: true,
              local_d1_fingerprint: "retained",
            }),
          ),
        ),
        writeFile: vi.fn(),
      };
      const bytes = new TextEncoder().encode("new");
      await writeWorkspaceFile(fixture as never, "package.json", bytes);
      expect(fixture.writeSource).toHaveBeenCalledWith(
        "/workspace/project/package.json",
        bytes,
        expect.any(Number),
      );
      expect(fixture.writeFile).toHaveBeenCalledWith(
        "/workspace/.vibeeasy-prepared.json",
        expect.any(Uint8Array),
        expect.any(Number),
      );
    },
  );
  it("finishes dependency invalidation after re-reading a committed write with a lost response", async () => {
    const bytes = new TextEncoder().encode("new");
    const fixture = {
      readSource: async () => bytes,
      writeSource: vi.fn(),
      readFile: vi.fn(async () =>
        new TextEncoder().encode(
          JSON.stringify({
            dependencies: true,
            local_d1_fingerprint: "retained",
          }),
        ),
      ),
      writeFile: vi.fn(async () => {}),
    };
    await writeWorkspaceFile(fixture as never, "package.json", bytes);
    expect(fixture.writeSource).not.toHaveBeenCalled();
    expect(fixture.writeFile).toHaveBeenCalledOnce();
    const encoded = fixture.writeFile.mock.calls[0] as unknown as [
      string,
      Uint8Array,
    ];
    expect(JSON.parse(new TextDecoder().decode(encoded[1]))).toMatchObject({
      dependencies: false,
      local_d1_fingerprint: "retained",
    });
  });
  it.each(["permission denied", "transport failure", "not a directory"])(
    "does not overwrite after uncertain read: %s",
    async (message) => {
      const fixture = {
        readSource: async () => {
          throw new Error(message);
        },
        writeSource: vi.fn(),
      };
      await expect(
        writeWorkspaceFile(fixture as never, "hello.txt", new Uint8Array([1])),
      ).rejects.toThrow(message);
      expect(fixture.writeSource).not.toHaveBeenCalled();
    },
  );
  it("does not replay a write with a lost response or invalidate a marker blindly", async () => {
    const fixture = {
      readSource: async () => null,
      writeSource: vi.fn(async () => {
        throw new Error("response lost");
      }),
      readFile: vi.fn(async () =>
        new TextEncoder().encode(
          JSON.stringify({
            dependencies: true,
            local_d1_fingerprint: "retained",
          }),
        ),
      ),
      writeFile: vi.fn(),
    };
    await expect(
      writeWorkspaceFile(fixture as never, "package.json", new Uint8Array([1])),
    ).rejects.toThrow("response lost");
    expect(fixture.writeSource).toHaveBeenCalledOnce();
    expect(fixture.writeFile).not.toHaveBeenCalled();
  });
});

// Execute the exact container producer with a narrow synchronous filesystem fake.
// Iterator/read counts prove that omitted subtrees and overflow are never scanned.
function enumerate(
  names: string[],
  maxEntries = MAX_LIST_ENTRIES,
  maxBytes = MAX_LIST_BYTES,
  relative = "",
  size: number | bigint = 1,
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
      size,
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
  return {
    result: stdout ? JSON.parse(stdout) : null,
    stdout,
    stderr,
    fs,
    index,
    exitCode: process.exitCode,
  };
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

  it("rejects stat sizes which cannot be represented exactly on the wire", () => {
    const output = enumerate(
      ["huge"],
      200,
      MAX_LIST_BYTES,
      "",
      BigInt(Number.MAX_SAFE_INTEGER) + 1n,
    );
    expect(output.result).toBeNull();
    expect(output.exitCode).toBe(3);
    expect(output.stderr).toBe("directory_read_failed");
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
      runCommand: vi.fn(async () => ({
        kind: "result",
        stdout,
        stderr: "",
        exit_code: 0,
        timed_out: false,
        truncated: false,
        execution_outcome: "completed",
        ...overrides,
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
    const readSource = vi
      .fn()
      .mockResolvedValue(new TextEncoder().encode("content"));
    await readWorkspaceFile(
      { readSource } as never,
      result.files[0]?.path ?? "missing",
    );
    expect(readSource).toHaveBeenCalledWith(
      "/workspace/project/src/ hello.ts ",
      expect.any(Number),
      expect.any(Number),
    );

    const input = fixture.runCommand.mock.calls[0] as unknown as [
      { argv: string[] },
    ];
    expect(input[0].argv.slice(3)).toEqual([
      "/workspace/project",
      "src",
      String(MAX_LIST_ENTRIES),
      String(MAX_LIST_BYTES),
    ]);
  });
  it.each([{ exit_code: 3 }, { truncated: true }, {}])(
    "fails closed on provider failure or malformed output: %j",
    async (overrides) => {
      await expect(
        listWorkspaceFiles(sandbox("invalid", overrides) as never),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
    },
  );
  it.each([
    { timed_out: true },
    { execution_outcome: "unknown" },
    { execution_outcome: "unknown", exit_code: 2 },
  ])(
    "never uses an uncertain listing as output or validation: %j",
    async (overrides) => {
      await expect(
        listWorkspaceFiles(
          sandbox('{"files":[],"truncated":false}', overrides) as never,
        ),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    },
  );
  it("rejects malformed/escaping paths before provider access", async () => {
    const fixture = sandbox("{}");
    for (const path of ["../outside", "src/../../outside", "bad\0path"]) {
      await expect(
        listWorkspaceFiles(fixture as never, path),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
    }
    expect(fixture.runCommand).not.toHaveBeenCalled();
  });
});
