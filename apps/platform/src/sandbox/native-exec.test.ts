import { afterEach, describe, expect, it, vi } from "vitest";
import { diagnosticData, getDiagnosticContext } from "../errors.js";
import { nativeAdmissions } from "./native-admission.js";
import { execNative } from "./native-exec.js";
import { nativeFiles, pinnedSource } from "./native-files.js";
import { SUPERVISOR } from "./native-io.js";
import { supervisedJson } from "./native-process.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function fixture(
  exitCode: Promise<number>,
  stdout = new ReadableStream(),
  stderr = new ReadableStream(),
) {
  const abort = vi.fn();
  const kill = vi.fn();
  const process = {
    exitCode,
    stdout,
    stderr,
    stdin: null,
    pid: 1,
    isPty: false,
    kill,
    resize: vi.fn(),
    output: vi.fn(),
  };
  const exec = vi.fn(
    async (_argv: string[], options?: ContainerExecOptions) => {
      options?.signal?.addEventListener("abort", abort);
      return process;
    },
  );
  return {
    container: { exec } as unknown as Pick<Container, "exec">,
    process,
    exec,
    abort,
    kill,
  };
}
const closed = () =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.close();
    },
  });

it("restricts every nested native launch without leaking authority to another invocation", async () => {
  const active = fixture(Promise.resolve(0));
  const ordinary = fixture(Promise.resolve(0));
  const generation = crypto.randomUUID();
  const assertRunning = vi.fn();
  await Promise.all([
    nativeAdmissions.run(
      {
        token: crypto.randomUUID(),
        pending: new Set(),
        active: { generation, assertRunning },
      },
      async () => {
        await Promise.resolve();
        await execNative(active.container, ["true"]);
        assertRunning.mockImplementationOnce(() => {
          throw Error("stopped");
        });
        await expect(execNative(active.container, ["true"])).rejects.toThrow(
          "stopped",
        );
      },
    ),
    execNative(ordinary.container, ["true"]),
  ]);
  expect(active.exec).toHaveBeenCalledExactlyOnceWith(
    [
      "node",
      SUPERVISOR,
      "active-exec",
      JSON.stringify({ generation, argv: ["true"] }),
    ],
    expect.anything(),
  );
  expect(ordinary.exec).toHaveBeenCalledExactlyOnceWith(
    ["true"],
    expect.anything(),
  );
});
afterEach(() => vi.useRealTimers());

describe("native process cancellation lifetime", () => {
  it.each([
    "role_identity_unknown",
    "distinctive native EIO reason",
    "role_identity_unknown\nsecret=canary",
  ])("retains a concrete bounded supervisor reason: %s", async (stderr) => {
    const f = fixture(
      Promise.resolve(70),
      closed(),
      new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(stderr));
          c.close();
        },
      }),
    );
    const error = await supervisedJson(
      f.container,
      "test",
      {},
      Date.now() + 1000,
      100,
    ).catch((error) => error);
    expect(error).toMatchObject({
      exit_code: 70,
      phase: "native.supervisor.exit",
    });
    expect(diagnosticData(error, "message")).toContain(stderr.split("\n")[0]);
    expect(diagnosticData(error, "message")).not.toContain("canary");
    expect(f.abort).not.toHaveBeenCalled();
    expect(f.kill).not.toHaveBeenCalled();
  });
  it("retains parser and launch/read failures with their actual phase", async () => {
    const bytes = (text: string) =>
      new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(new TextEncoder().encode(text));
          c.close();
        },
      });
    const invalid = fixture(
      Promise.resolve(0),
      bytes("invalid response secret=canary"),
      closed(),
    );
    const parsed = await supervisedJson(
      invalid.container,
      "test",
      {},
      Date.now() + 1000,
      100,
    ).catch((error) => error);
    expect(parsed).toBeInstanceOf(SyntaxError);
    expect(getDiagnosticContext(parsed)).toMatchObject({
      phase: "native.supervisor.parse",
    });
    expect(diagnosticData(parsed, "message")).not.toContain("canary");
    const launch = new Error("container launch refused");
    const launched = await supervisedJson(
      {
        exec: async () => {
          throw launch;
        },
      },
      "test",
      {},
      Date.now() + 1000,
      100,
    ).catch((error) => error);
    expect(launched).toBe(launch);
    expect(getDiagnosticContext(launched)).toMatchObject({
      phase: "native.supervisor.launch",
    });
    const read = new Error("native pipe disconnected");
    const f = fixture(
      Promise.resolve(0),
      new ReadableStream({
        start(c) {
          c.error(read);
        },
      }),
      closed(),
    );
    const rejected = await supervisedJson(
      f.container,
      "test",
      {},
      Date.now() + 1000,
      100,
    ).catch((error) => error);
    expect(rejected).toBe(read);
    expect(getDiagnosticContext(rejected)).toMatchObject({
      phase: "native.supervisor.read",
    });
    expect(rejected).not.toHaveProperty("exit_code");
  });
  it("finishes normal bounded output without retaining its operation timer", async () => {
    vi.useFakeTimers();
    const f = fixture(
      Promise.resolve(0),
      new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('{"ok":true}'));
          c.close();
        },
      }),
      closed(),
    );
    await expect(
      supervisedJson(f.container, "test", {}, Date.now() + 100, 100),
    ).resolves.toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(100);
    expect(vi.getTimerCount()).toBe(0);
    expect(f.abort).not.toHaveBeenCalled();
  });
  it.each(["stdout", "stderr", "both"])(
    "bounds pending %s after confirmed exit without signalling the handle",
    async (pending) => {
      vi.useFakeTimers();
      const cancelled = vi.fn();
      const pipe = () => new ReadableStream<Uint8Array>({ cancel: cancelled });
      const f = fixture(
        Promise.resolve(0),
        pending === "stderr" ? closed() : pipe(),
        pending === "stdout" ? closed() : pipe(),
      );
      const result = supervisedJson(
        f.container,
        "test",
        {},
        Date.now() + 100,
        100,
      );
      const assertion = expect(result).rejects.toThrow("deadline");
      await vi.advanceTimersByTimeAsync(100);
      await assertion;
      expect(f.abort).not.toHaveBeenCalled();
      expect(f.kill).not.toHaveBeenCalled();
      expect(cancelled).toHaveBeenCalledTimes(pending === "both" ? 2 : 1);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
  it("cancels sibling pipes on a post-exit byte overflow", async () => {
    const f = fixture(
      Promise.resolve(0),
      new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(10));
        },
      }),
    );
    await expect(
      supervisedJson(f.container, "test", {}, Date.now() + 1000, 1),
    ).rejects.toThrow("byte limit");
    expect(f.abort).not.toHaveBeenCalled();
    expect(f.kill).not.toHaveBeenCalled();
  });
  it("forwards a live deadline once and keeps the result unknown", async () => {
    vi.useFakeTimers();
    const exit = deferred<number>();
    const f = fixture(exit.promise);
    const result = supervisedJson(
      f.container,
      "test",
      {},
      Date.now() + 100,
      100,
    );
    const assertion = expect(result).rejects.toThrow("unknown");
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(f.abort).toHaveBeenCalledOnce();
    exit.resolve(-1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("guards explicit Files cleanup kill as well as its signal after exit", async () => {
    const exit = deferred<number>();
    const f = fixture(exit.promise);
    const parent = new AbortController();
    const process = await execNative(f.container, ["test"], {
      signal: parent.signal,
    });
    exit.resolve(0);
    await process.exitCode;
    parent.abort();
    process.kill(9);
    expect(f.abort).not.toHaveBeenCalled();
    expect(f.kill).not.toHaveBeenCalled();
  });
  it("rejects a pre-aborted launch, detaches on launch failure and preserves rejected exit", async () => {
    const parent = new AbortController();
    const f = fixture(Promise.resolve(0));
    parent.abort(new Error("pre-aborted"));
    await expect(
      execNative(f.container, ["test"], { signal: parent.signal }),
    ).rejects.toThrow("pre-aborted");
    expect(f.exec).not.toHaveBeenCalled();
    const active = new AbortController();
    const remove = vi.spyOn(active.signal, "removeEventListener");
    await expect(
      execNative(
        {
          exec: async () => {
            throw Error("launch failed");
          },
        },
        ["test"],
        { signal: active.signal },
      ),
    ).rejects.toThrow("launch failed");
    expect(remove).toHaveBeenCalledOnce();
    const exit = deferred<number>();
    const failed = fixture(exit.promise);
    const process = await execNative(failed.container, ["test"], {
      signal: active.signal,
    });
    const cause = new Error("exit observation lost");
    exit.reject(cause);
    await expect(process.exitCode).rejects.toBe(cause);
    active.abort();
    process.kill();
    expect(failed.abort).not.toHaveBeenCalled();
    expect(failed.kill).not.toHaveBeenCalled();
  });
  it("observes immediate exit and handles cancellation during launch without duplicate signalling", async () => {
    const parent = new AbortController();
    const launch = deferred<ExecProcess>();
    const f = fixture(Promise.resolve(0));
    const starting = execNative(
      {
        exec: async (_argv, options) => {
          options?.signal?.addEventListener("abort", f.abort);
          return launch.promise;
        },
      },
      ["test"],
      { signal: parent.signal },
    );
    parent.abort();
    launch.resolve(f.process as ExecProcess);
    const process = await starting;
    await process.exitCode;
    process.kill();
    expect(f.abort).toHaveBeenCalledOnce();
    expect(f.kill).not.toHaveBeenCalled();
    const immediate = fixture(Promise.resolve(0));
    const controller = new AbortController();
    const ready = await execNative(immediate.container, ["test"], {
      signal: controller.signal,
    });
    controller.abort();
    ready.kill();
    expect(immediate.abort).not.toHaveBeenCalled();
    expect(immediate.kill).not.toHaveBeenCalled();
  });
  it("preserves same-boundary exit-before-abort ordering and removes listeners on success", async () => {
    const exit = deferred<number>();
    const f = fixture(exit.promise);
    const parent = new AbortController();
    const remove = vi.spyOn(parent.signal, "removeEventListener");
    await execNative(f.container, ["test"], { signal: parent.signal });
    exit.resolve(0);
    queueMicrotask(() => parent.abort());
    await exit.promise;
    expect(f.abort).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();
  });
  it("the actual Files parser cannot kill or abort an exited shim with pending control output", async () => {
    vi.useFakeTimers();
    const f = fixture(Promise.resolve(0));
    const parent = new AbortController();
    const result = nativeFiles(f.container).mkdir("/workspace/test", {
      signal: parent.signal,
    });
    const assertion = expect(result).rejects.toThrow("expired");
    await vi.advanceTimersByTimeAsync(1);
    parent.abort(new Error("expired"));
    await assertion;
    expect(f.abort).not.toHaveBeenCalled();
    expect(f.kill).not.toHaveBeenCalled();
  });
});

describe("file-pin cleanup lifetime", () => {
  it.each(["early_exit", "stalled_close", "parse_failure"])(
    "bounds %s without masking the initiating failure",
    async (mode) => {
      vi.useFakeTimers();
      const exit = deferred<number>();
      const f = fixture(exit.promise);
      const workStarted = deferred<void>();
      const workDone = deferred<void>();
      f.exec.mockImplementation(async (argv, options) => {
        options?.signal?.addEventListener("abort", f.abort);
        return {
          ...f.process,
          stdin: new WritableStream({ close: () => new Promise(() => {}) }),
          stdout: new ReadableStream({
            start(c) {
              c.enqueue(
                new TextEncoder().encode(
                  mode === "parse_failure"
                    ? "bad\n"
                    : `${JSON.stringify({
                        token: argv[5],
                        pid: 1,
                        path: "/proc/1/fd/3",
                        parent: "/proc/1/fd/4",
                        name: "source",
                      })}\n`,
                ),
              );
            },
          }),
        } as never;
      });
      const result = pinnedSource(
        f.container,
        "read",
        "/workspace/project/source",
        Date.now() + 100,
        async () => {
          workStarted.resolve();
          if (mode === "early_exit") return workDone.promise;
          throw new Error("primary source failure");
        },
      );
      const assertion =
        mode === "parse_failure"
          ? expect(result).rejects.toBeInstanceOf(SyntaxError)
          : expect(result).rejects.toThrow(
              mode === "early_exit"
                ? "exited during source operation"
                : "primary source failure",
            );
      if (mode !== "parse_failure") await workStarted.promise;
      if (mode === "early_exit") exit.resolve(0);
      await vi.advanceTimersByTimeAsync(100);
      await assertion;
      if (mode === "early_exit") {
        expect(f.abort).not.toHaveBeenCalled();
        workDone.resolve();
      } else exit.resolve(0);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
  it("allows a proven missing read even when helper exit precedes metadata parsing", async () => {
    const f = fixture(Promise.resolve(0));
    f.exec.mockResolvedValue({
      ...f.process,
      stdin: new WritableStream(),
      stdout: new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('{"error":"ENOENT"}\n'));
          c.close();
        },
      }),
    } as never);
    const work = vi.fn();
    await expect(
      pinnedSource(
        f.container,
        "read",
        "/workspace/project/source",
        Date.now() + 1000,
        work,
      ),
    ).resolves.toBeNull();
    expect(work).not.toHaveBeenCalled();
    expect(f.abort).not.toHaveBeenCalled();
    expect(f.kill).not.toHaveBeenCalled();
  });
  it("cannot acknowledge a source write when its descriptor helper exits early", async () => {
    const exit = deferred<number>();
    const f = fixture(exit.promise);
    const begun = deferred<void>();
    const complete = deferred<void>();
    f.exec.mockImplementation(async (argv, options) => {
      options?.signal?.addEventListener("abort", f.abort);
      return {
        ...f.process,
        stdin: new WritableStream(),
        stdout: new ReadableStream({
          start(c) {
            c.enqueue(
              new TextEncoder().encode(
                `${JSON.stringify({ token: argv[5], pid: 1, path: "/proc/1/fd/3", parent: "/proc/1/fd/4", name: "source", temporary: `.vibeeasy-write-${crypto.randomUUID()}` })}\n`,
              ),
            );
          },
        }),
      } as never;
    });
    const result = pinnedSource(
      f.container,
      "write",
      "/workspace/project/source",
      Date.now() + 1000,
      async () => {
        begun.resolve();
        return complete.promise;
      },
    );
    const assertion = expect(result).rejects.toThrow(
      "exited during source operation",
    );
    await begun.promise;
    exit.resolve(0);
    await assertion;
    complete.resolve();
    expect(f.abort).not.toHaveBeenCalled();
    expect(f.kill).not.toHaveBeenCalled();
  });
});
