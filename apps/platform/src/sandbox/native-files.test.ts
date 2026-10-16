import { describe, expect, it, vi } from "vitest";
import {
  atomicNativeWrite,
  missingFile,
  nativeFiles,
  readNativeFile,
} from "./native-files.js";

function errno(code: string) {
  return Object.assign(new Error("private filesystem cause"), {
    name: "SandboxFileError",
    code,
    operation: "readFile",
    path: "/workspace/project/source",
    detail: "private",
  });
}
describe("native Files safety", () => {
  it("drains bounded stdout before SDK opening control when the transport serializes channels", async () => {
    let consumed!: () => void;
    const drained = new Promise<void>((resolve) => {
      consumed = resolve;
    });
    const stdout = new ReadableStream<Uint8Array>(
      {
        pull(control) {
          control.enqueue(new TextEncoder().encode("abc"));
          control.close();
          consumed();
        },
      },
      { highWaterMark: 0 },
    );
    const stderr = new ReadableStream<Uint8Array>(
      {
        async pull(control) {
          await drained;
          // Two success frames from the pinned shim: open, then terminal.
          control.enqueue(
            new Uint8Array([
              83, 66, 88, 70, 1, 0, 0, 0, 0, 0, 83, 66, 88, 70, 1, 0, 0, 0, 0,
              0,
            ]),
          );
          control.close();
        },
      },
      { highWaterMark: 0 },
    );
    const kill = vi.fn();
    const container = {
      exec: async () => ({
        stdout,
        stderr,
        exitCode: Promise.resolve(0),
        kill,
      }),
    };
    expect(
      new TextDecoder().decode(
        (await readNativeFile(
          nativeFiles(container as never, 4),
          "/source",
          4,
          AbortSignal.timeout(1000),
        )) ?? undefined,
      ),
    ).toBe("abc");
    expect(kill).not.toHaveBeenCalled();
  });
  it("retains the originating byte-limit failure while opening control is blocked", async () => {
    const kill = vi.fn();
    const container = {
      exec: async () => ({
        stdout: new ReadableStream<Uint8Array>({
          start(control) {
            control.enqueue(new Uint8Array(5));
          },
        }),
        stderr: new ReadableStream<Uint8Array>(),
        exitCode: new Promise<number>(() => {}),
        kill,
      }),
    };
    await expect(
      readNativeFile(
        nativeFiles(container as never, 4),
        "/source",
        4,
        AbortSignal.timeout(1000),
      ),
    ).rejects.toThrow("Native byte limit exceeded");
    expect(kill).toHaveBeenCalledWith(9);
  });
  it.each(["ENOENT", "EACCES", "ENOTDIR"])(
    "recognizes only proven missing-file errno: %s",
    async (code) => {
      const readFile = vi.fn(async () => {
        throw errno(code);
      });
      if (code === "ENOENT")
        expect(
          await readNativeFile(
            { readFile } as never,
            "/workspace/project/source",
            4,
            new AbortController().signal,
          ),
        ).toBeNull();
      else
        await expect(
          readNativeFile(
            { readFile } as never,
            "/workspace/project/source",
            4,
            new AbortController().signal,
          ),
        ).rejects.toMatchObject({ code });
      expect(missingFile(new Error("ENOENT"))).toBe(false);
    },
  );
  it("does not turn a vanished pin or late ENOENT into absent source", async () => {
    const files = {
      readFile: async () => {
        throw errno("ENOENT");
      },
    };
    await expect(
      readNativeFile(
        files as never,
        "/proc/10/fd/3",
        4,
        new AbortController().signal,
        false,
      ),
    ).rejects.toMatchObject({ code: "ENOENT" });
    const late = {
      readFile: async () =>
        new Response(
          new ReadableStream({
            start(control) {
              control.error(errno("ENOENT"));
            },
          }),
        ),
    };
    await expect(
      readNativeFile(
        late as never,
        "/workspace/project/source",
        4,
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("bounds before collecting an oversized first chunk and cancels the read", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(control) {
        control.enqueue(new Uint8Array(100000));
      },
      cancel,
    });
    await expect(
      readNativeFile(
        { readFile: async () => new Response(body) } as never,
        "/workspace/project/source",
        4,
        new AbortController().signal,
      ),
    ).rejects.toThrow("byte limit");
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("does not interpret malformed/interrupting responses as absence", async () => {
    for (const readFile of [
      async () => ({}),
      async () =>
        new Response(
          new ReadableStream({
            start(control) {
              control.error(new Error("stream interrupted"));
            },
          }),
        ),
    ])
      await expect(
        readNativeFile(
          { readFile } as never,
          "/workspace/project/source",
          4,
          new AbortController().signal,
        ),
      ).rejects.toThrow();
  });
  it.each(["write", "rename"])(
    "cleans only the owned temporary path after %s failure",
    async (phase) => {
      const paths: string[] = [];
      const fixture = {
        mkdir: vi.fn(async () => {}),
        writeFile: vi.fn(async (path: string) => {
          paths.push(path);
          if (phase === "write") throw new Error("interrupted");
        }),
        rename: vi.fn(async () => {
          throw new Error("interrupted");
        }),
        remove: vi.fn(async () => {}),
      };
      const destination = "/workspace/project/source";
      await expect(
        atomicNativeWrite(
          fixture as never,
          destination,
          new Uint8Array([1]),
          new AbortController().signal,
        ),
      ).rejects.toThrow("interrupted");
      expect(fixture.remove).toHaveBeenCalledWith(
        paths[0],
        expect.objectContaining({ force: true }),
      );
      expect(paths[0]).toMatch(/^\/workspace\/project\/\.vibeeasy-write-/);
      expect(paths[0]).not.toBe(destination);
      expect(fixture.writeFile).toHaveBeenCalledOnce();
      if (phase === "write") expect(fixture.rename).not.toHaveBeenCalled();
    },
  );
  it("retains inspect-first when the rename committed but its response was lost", async () => {
    let content = "old";
    let pending = "";
    const fixture = {
      mkdir: async () => {},
      writeFile: async (_path: string, bytes: Uint8Array) => {
        pending = new TextDecoder().decode(bytes);
      },
      rename: vi.fn(async () => {
        content = pending;
        throw new Error("response lost");
      }),
      remove: vi.fn(async () => {}),
    };
    await expect(
      atomicNativeWrite(
        fixture as never,
        "/workspace/project/source",
        new TextEncoder().encode("new"),
        new AbortController().signal,
      ),
    ).rejects.toThrow("response lost");
    expect(content).toBe("new");
    expect(fixture.rename).toHaveBeenCalledOnce();
  });
});
