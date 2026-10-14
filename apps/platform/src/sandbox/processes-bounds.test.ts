import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getDiagnosticContext,
  projectPrivateError,
  publicError,
} from "../errors.js";
import { OperationDeadline } from "./deadlines.js";
import { decodeBytes, executionEnvironment } from "./native-io.js";
import { commandReply, withNativeDeadline } from "./native-process.js";
import {
  DEV_SERVER_ARGV,
  getDevServerLogs,
  getDevServerStartupEvidence,
  runCommand,
  startDevServer,
} from "./processes.js";

const completed = {
  kind: "result" as const,
  exit_code: 0,
  stdout: "done",
  stderr: "",
  timed_out: false,
  truncated: false,
  execution_outcome: "completed" as const,
};
afterEach(() => vi.useRealTimers());

describe("native command boundary", () => {
  it("passes argv, explicit environment/cwd and the original deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(10000);
    const run = vi.fn(async () => completed);
    const result = await runCommand({ runCommand: run }, ["git", "status"], {
      timeoutMs: 5000,
      deadline: new OperationDeadline(2000),
      maxOutputBytes: 7,
    });
    // Native framing must not leak through the advertised REST/MCP contract.
    expect(result).toEqual({
      exit_code: 0,
      stdout: "done",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "completed",
    });
    expect(run).toHaveBeenCalledWith({
      argv: ["git", "status"],
      cwd: "/workspace/project",
      env: executionEnvironment(),
      deadlineMs: 12000,
      maxOutputBytes: 7,
    });
  });
  it("never launches with an exhausted deadline", async () => {
    const run = vi.fn();
    await expect(
      runCommand({ runCommand: run }, ["mutate"], {
        deadline: OperationDeadline.fromDeadline(Date.now() - 1),
      }),
    ).rejects.toMatchObject({ code: "execution.outcome_unknown" });
    expect(run).not.toHaveBeenCalled();
  });
  it("preserves legitimate nonzero exits and ambiguous timeout outcomes", async () => {
    expect(
      await runCommand(
        { runCommand: async () => ({ ...completed, exit_code: 124 }) },
        ["exit"],
      ),
    ).toMatchObject({
      exit_code: 124,
      timed_out: false,
      execution_outcome: "completed",
    });
    expect(
      await runCommand(
        { runCommand: async () => ({ ...completed, timed_out: true }) },
        ["mutate"],
      ),
    ).toMatchObject({ timed_out: true, execution_outcome: "unknown" });
  });
  it("preserves exit-zero unknown for public exec and rejects missing certainty", async () => {
    await expect(
      runCommand(
        {
          runCommand: async () => ({
            ...completed,
            execution_outcome: "unknown",
          }),
        },
        ["true"],
      ),
    ).resolves.toMatchObject({
      exit_code: 0,
      timed_out: false,
      execution_outcome: "unknown",
    });
    const { execution_outcome: _, ...missing } = completed;
    await expect(
      runCommand({ runCommand: async () => missing } as never, ["true"]),
    ).rejects.toMatchObject({ code: "execution.outcome_unknown" });
  });

  it("does not equate RPC rejection with non-execution", async () => {
    const run = vi.fn(async () => {
      throw new Error("secret transport failure");
    });
    await expect(
      runCommand({ runCommand: run }, ["mutate"]),
    ).rejects.toMatchObject({ code: "execution.outcome_unknown" });
    expect(run).toHaveBeenCalledOnce();
    await expect(
      runCommand({ runCommand: async () => ({ kind: "not_started" }) }, [
        "absent",
      ]),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });
  it("rejects oversized supervisor output and drops partial UTF-8 ends", () => {
    expect(() =>
      commandReply({ ...completed, stdout: btoa("oversized") }, 2),
    ).toThrow("byte limit");
    const bytes = new TextEncoder().encode("a😀");
    expect(decodeBytes(bytes.subarray(0, 3))).toBe("a");
    expect(decodeBytes(bytes.subarray(2))).toBe("");
  });
  it("clears cancellation after completion, including failure paths", async () => {
    vi.useFakeTimers();
    const abort = vi.fn();
    const action = (signal: AbortSignal) => {
      signal.addEventListener("abort", abort);
      return Promise.resolve(3);
    };
    await expect(withNativeDeadline(Date.now() + 100, action)).resolves.toBe(3);
    await expect(
      withNativeDeadline(Date.now() + 100, async (signal) => {
        signal.addEventListener("abort", abort);
        throw new Error("failed");
      }),
    ).rejects.toThrow("failed");
    await vi.advanceTimersByTimeAsync(101);
    expect(abort).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("bounds an interrupted native wait and cancels inside the DO", async () => {
    vi.useFakeTimers();
    const abort = vi.fn();
    const waiting = withNativeDeadline(Date.now() + 100, async (signal) => {
      signal.addEventListener("abort", abort);
      return new Promise(() => {});
    });
    const assertion = expect(waiting).rejects.toThrow("outcome unknown");
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(abort).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("managed process boundary", () => {
  it("allows native probe overhead while keeping the original readiness deadline", async () => {
    vi.useFakeTimers();
    const started = Date.now();
    const run = vi.fn(async (input: { deadlineMs: number }) => {
      const remaining = input.deadlineMs - Date.now();
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(3000, remaining)),
      );
      return {
        ...completed,
        stdout: "200",
        timed_out: remaining < 3000,
        execution_outcome: remaining < 3000 ? "unknown" : "completed",
      };
    });
    const startup = startDevServer(
      {
        startRole: async () => ({ id: "dev" }),
        inspectRole: async () => ({ state: "running" }),
        runCommand: run,
        roleLogs: async () => ({ stdout: "", stderr: "", truncated: false }),
        stopRole: async () => true,
      } as never,
      { timeoutMs: 8000 },
    );
    const assertion = expect(startup).resolves.toEqual({
      processId: "dev",
      port: 5173,
    });
    await vi.advanceTimersByTimeAsync(3000);
    await assertion;
    expect(run).toHaveBeenCalledOnce();
    expect(run.mock.calls[0]?.[0].deadlineMs).toBeLessThanOrEqual(
      started + 6000,
    );
    expect(vi.getTimerCount()).toBe(0);
  });
  it("observes logs through the narrow role API without startup", async () => {
    const roleLogs = vi.fn(async () => ({
      process_id: null,
      stdout: "",
      stderr: "",
      truncated: false,
      status: "not_running",
    }));
    expect(await getDevServerLogs({ roleLogs } as never, 7)).toMatchObject({
      status: "not_running",
    });
    expect(roleLogs).toHaveBeenCalledWith("dev", 7);
  });
  it("propagates an independent provider logs rejection distinctly from no process", async () => {
    const cause = new Error("logs provider disconnected");
    await expect(
      getDevServerLogs({
        roleLogs: async () => {
          throw cause;
        },
      } as never),
    ).rejects.toMatchObject({
      code: "workspace.unavailable",
      cause,
      diagnostic: { phase: "workspace.logs" },
    });
  });
  it("gates startup on an actual response at the configured port", async () => {
    const inspectRole = vi.fn(async () => ({ state: "running" }));
    const run = vi.fn(async () => ({ ...completed, stdout: "200" }));
    const startRole = vi.fn(async () => ({ id: "ready" }));
    expect(
      await startDevServer({
        startRole,
        inspectRole,
        runCommand: run,
      } as never),
    ).toEqual({ processId: "ready", port: 5173 });
    expect(startRole).toHaveBeenCalledWith(
      "dev",
      expect.objectContaining({
        argv: [...DEV_SERVER_ARGV],
        env: expect.objectContaining({
          NODE_ENV: "development",
          HOME: "/root",
        }),
        cwd: "/workspace/project",
      }),
    );
    expect(run.mock.calls[0]).toBeDefined();
  });
  it.each([true, false])(
    "unknown HTTP probe stays unknown after cleanup success=%s",
    async (cleanup) => {
      const stopRole = vi.fn(async () => {
        if (!cleanup) throw Error("cleanup failed");
        return true;
      });
      await expect(
        startDevServer({
          startRole: async () => ({ id: "dev" }),
          inspectRole: async () => ({ state: "running" }),
          runCommand: async () => ({
            ...completed,
            stdout: "200",
            execution_outcome: "unknown",
          }),
          roleLogs: async () => ({ stdout: "", stderr: "", truncated: false }),
          stopRole,
        } as never),
      ).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
        cause: cleanup
          ? { code: "workspace.outcome_unknown" }
          : {
              cause: { code: "workspace.outcome_unknown" },
              errors: expect.arrayContaining([
                expect.objectContaining({ message: "cleanup failed" }),
              ]),
            },
      });
      expect(stopRole).toHaveBeenCalledOnce();
    },
  );

  it("keeps malformed probe uncertainty after successful role cleanup", async () => {
    await expect(
      startDevServer({
        startRole: async () => ({ id: "dev" }),
        inspectRole: async () => ({ state: "running" }),
        runCommand: async () => ({
          ...completed,
          execution_outcome: undefined,
        }),
        stopRole: async () => true,
        roleLogs: async () => ({ stdout: "", stderr: "", truncated: false }),
      } as never),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
      cause: { code: "execution.outcome_unknown" },
    });
  });

  it("retains unacknowledged startup without stopping a possible live role", async () => {
    const stopRole = vi.fn();
    await expect(
      startDevServer({
        startRole: async () => {
          throw Error("launch acknowledgement lost");
        },
        stopRole,
      } as never),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
      cause: { message: "launch acknowledgement lost" },
    });
    expect(stopRole).not.toHaveBeenCalled();
  });

  it("captures bounded private startup evidence and verifies cleanup", async () => {
    const sink = vi.spyOn(console, "error").mockImplementation(() => {});
    const stopRole = vi.fn(async () => true);
    const fixture = {
      startRole: async () => ({ id: "failed" }),
      inspectRole: async () => ({ state: "exited" }),
      roleLogs: async () => ({
        stdout: "",
        stderr:
          "SyntaxError: Unexpected token in generated module\nsecret=canary",
        truncated: true,
      }),
      stopRole,
    };
    const error = await startDevServer(fixture as never).catch(
      (error) => error,
    );
    expect(error).toMatchObject({ code: "workspace.unavailable" });
    expect(getDevServerStartupEvidence(error)).toMatchObject({
      failure: "early_exit",
      processState: "exited",
      stderr:
        "SyntaxError: Unexpected token in generated module\nsecret=[REDACTED]",
      outputCategory: "syntax",
      outputTruncated: true,
      cleanup: "ok",
    });
    expect(JSON.stringify(publicError(error))).not.toContain("secret");
    expect(stopRole).toHaveBeenCalledOnce();
    expect(getDiagnosticContext(error)?.startup_failure_reason).toBe(
      "SyntaxError: Unexpected token in generated module",
    );
    const reference = getDiagnosticContext(error)?.startup_diagnostic_id;
    expect(sink).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "workspace.startup_failed",
        startup_diagnostic_id: reference,
      }),
    );
    const emitted = JSON.stringify(sink.mock.calls);
    expect(emitted).toContain("SyntaxError: Unexpected token");
    expect(emitted).not.toContain("canary");
    const generic = JSON.stringify(projectPrivateError(error).evidence);
    expect(generic).toContain(
      "SyntaxError: Unexpected token in generated module",
    );
    expect(generic).not.toContain("canary");
    sink.mockRestore();
  });
  it("retains startup failure and truthful delivery status when restricted capture fails", async () => {
    const sink = vi.spyOn(console, "error").mockImplementation(() => {
      throw Error("sink disconnected");
    });
    try {
      const error = await startDevServer({
        startRole: async () => ({ id: "failed" }),
        inspectRole: async () => ({ state: "exited" }),
        roleLogs: async () => ({
          stdout: "",
          stderr: "SyntaxError: distinct native failure",
          truncated: false,
        }),
        stopRole: async () => true,
      } as never).catch((error) => error);
      expect(error).toMatchObject({
        code: "workspace.unavailable",
        cause: { message: "managed_role_exited_before_ready" },
      });
      expect(getDiagnosticContext(error)).toMatchObject({
        startup_diagnostic_delivery: "sink_failed",
      });
      expect(getDevServerStartupEvidence(error)?.stderr).toContain(
        "distinct native failure",
      );
    } finally {
      sink.mockRestore();
    }
  });
  it("retains unknown outcome if readiness/inspection/cleanup fail", async () => {
    const error = await startDevServer({
      startRole: async () => ({ id: "uncertain" }),
      inspectRole: async () => {
        throw new Error("disconnected");
      },
      roleLogs: async () => {
        throw new Error("logs failed");
      },
      stopRole: async () => {
        throw new Error("cleanup failed");
      },
    } as never).catch((error) => error);
    expect(error).toMatchObject({ code: "workspace.outcome_unknown" });
    const evidence = JSON.stringify(projectPrivateError(error).evidence);
    expect(evidence).toContain("disconnected");
    expect(evidence).toContain("logs failed");
    expect(evidence).toContain("cleanup failed");
    expect(getDevServerStartupEvidence(error)).toMatchObject({
      statusInspection: "failed",
      outputInspection: "failed",
      cleanup: "failed",
    });
  });
});
