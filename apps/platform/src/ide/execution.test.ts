import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  formatExecutionId,
  formatProjectId,
  parseExecutionId,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { AdmittedIdeOperations } from "./admitted-operations.js";
import { HeadlessIdeService } from "./service.js";

const internalProjectId = "019a1234-5678-7000-8000-000000000001";
const publicProjectId = formatProjectId(internalProjectId);
const nativeExecutionId = "019b0000-0000-7000-8000-000000000001";
const publicExecutionId = formatExecutionId(
  nativeExecutionId,
  internalProjectId,
);
const inspection = {
  executionId: nativeExecutionId,
  status: "running" as const,
  commandStatus: "running",
  activity: "active" as const,
  executionOutcome: "unknown" as const,
  exitCode: null,
  signal: null,
  outputFailure: false,
  truncated: false,
  stdout: "partial",
  stderr: "",
  stdoutCursor: 7,
  stderrCursor: 0,
};

describe("resumable Project execution service", () => {
  function fixture() {
    const events: string[] = [];
    const project = {
      id: internalProjectId,
      publicId: publicProjectId,
      workspaceId: internalProjectId,
    };
    const getAuthorizedProject = vi.fn(async () => {
      events.push("authorize");
      return project;
    });
    const projects = {
      getAuthorizedProject,
      markDevelopmentStarted: vi.fn(async () => {}),
      touchAuthorizedActivity: vi.fn(async () => {}),
    };
    const runtime = {
      startExec: vi.fn(async () => {
        events.push("start");
        return inspection;
      }),
      inspectExecution: vi.fn(async () => {
        events.push("inspect");
        return {
          ...inspection,
          status: "terminal" as const,
          commandStatus: "exited",
          activity: "settled" as const,
          executionOutcome: "completed" as const,
          exitCode: 1,
        };
      }),
      cancelExecution: vi.fn(async () => {
        events.push("cancel");
        return {
          ...inspection,
          status: "terminal" as const,
          commandStatus: "cancelled",
          activity: "settled" as const,
          executionOutcome: "completed" as const,
        };
      }),
      processes: vi.fn(async () => []),
      inspect: vi.fn(async () => ({
        last_execution: {
          execution_id: nativeExecutionId,
          status: "running" as const,
          command_status: "running",
          activity: "active" as const,
          execution_outcome: "unknown" as const,
        },
      })),
    };
    const admission = {
      withWorkspaceMutation: vi.fn(
        async (
          _id: string,
          action: (control: {
            advance: () => Promise<number>;
          }) => Promise<unknown>,
        ) => action({ advance: async () => 1 }),
      ),
    };
    const sources = {
      template: vi.fn(async () => ({
        branch: "dev",
        databaseEnabled: false,
        accountsEnabled: false,
        template: { versionId: "v", sourceRef: "r", bootstrapAllowed: true },
      })),
      currentCheckpoint: vi.fn(async () => null),
    };
    const operations = () =>
      new AdmittedIdeOperations(
        null,
        projects as never,
        runtime as never,
        admission as never,
        undefined,
        DEFAULT_QUOTA_POLICY,
        DEFAULT_RUNTIME_CONFIG,
        undefined,
        undefined,
        {} as never,
        undefined,
        sources as never,
      );
    const service = new HeadlessIdeService(
      async (action) => action({ projects: projects as never }),
      admission as never,
      async () => {},
      operations,
    );
    return { service, runtime, projects, events };
  }

  it("starts once, resumes by cursor and exposes terminal nonzero without relaunch", async () => {
    const { service, runtime, events } = fixture();
    const started = await service.exec({ userId: "user-1" }, publicProjectId, [
      "pnpm",
      "test",
    ]);
    expect(started).toMatchObject({
      execution_id: publicExecutionId,
      status: "running",
      execution_outcome: "unknown",
      retry_after_ms: 1000,
      stdout_cursor: 7,
    });
    const inspected = await service.inspectExecution(
      { userId: "user-1" },
      publicProjectId,
      started.execution_id,
      7,
      0,
      30_000,
    );
    expect(inspected).toMatchObject({
      execution_id: publicExecutionId,
      status: "terminal",
      exit_code: 1,
      command_status: "exited",
    });
    expect(runtime.inspectExecution).toHaveBeenCalledWith(
      internalProjectId,
      nativeExecutionId,
      { stdoutCursor: 7, stderrCursor: 0 },
      30_000,
      undefined,
    );
    expect(runtime.startExec).toHaveBeenCalledTimes(1);
    expect(events.indexOf("authorize")).toBeLessThan(events.indexOf("start"));
  });

  it("rejects foreign Project selectors before native inspect or cancel", async () => {
    const { service, runtime, projects } = fixture();
    const foreign = formatExecutionId(
      nativeExecutionId,
      "019a1234-5678-7000-8000-000000000002",
    );
    await expect(
      service.inspectExecution({ userId: "user-1" }, publicProjectId, foreign),
    ).rejects.toMatchObject({ code: "project.not_found" });
    await expect(
      service.cancelExecution({ userId: "user-1" }, publicProjectId, foreign),
    ).rejects.toMatchObject({ code: "project.not_found" });
    expect(projects.getAuthorizedProject).toHaveBeenCalled();
    expect(runtime.inspectExecution).not.toHaveBeenCalled();
    expect(runtime.cancelExecution).not.toHaveBeenCalled();
    expect(parseExecutionId(publicExecutionId, internalProjectId)).toBe(
      nativeExecutionId,
    );
  });

  it("discovers the exact latest execution after a lost start response", async () => {
    const { service, runtime } = fixture();
    runtime.startExec.mockRejectedValueOnce(new Error("lost start response"));
    await expect(
      service.exec({ userId: "user-1" }, publicProjectId, ["pnpm", "test"]),
    ).rejects.toThrow("lost start response");
    const observed = await service.processes(
      { userId: "user-1" },
      publicProjectId,
    );
    expect(observed.last_execution).toMatchObject({
      execution_id: publicExecutionId,
      status: "running",
    });
    expect(runtime.startExec).toHaveBeenCalledTimes(1);
    expect(runtime.inspect).toHaveBeenCalledTimes(1);
  });
});
