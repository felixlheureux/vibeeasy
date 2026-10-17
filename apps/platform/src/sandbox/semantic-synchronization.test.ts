import { describe, expect, it, vi } from "vitest";
import {
  createProjectLoadTracker,
  createSourceSynchronizer,
} from "../../semantic/synchronization.mts";

const begin = (token: string) => ({
  token,
  value: { kind: "begin", title: "Initializing JS/TS language features…" },
});
const end = (token: string) => ({ token, value: { kind: "end" } });
const deadline = () => Date.now() + 1_000;

describe("semantic project-load synchronization", () => {
  it("arms before open and waits past reload response for the matching finish", async () => {
    const loads = createProjectLoadTracker();
    const steps: string[] = [];
    const sync = createSourceSynchronizer(
      async () => {
        steps.push("reload");
      },
      async () => {
        steps.push("projectInfo");
        return { configFileName: "/workspace/project/tsconfig.json" };
      },
      loads,
    );
    const pending = sync.ensure(
      1,
      "index.ts",
      () => {
        steps.push("open");
      },
      deadline(),
    );
    await vi.waitFor(() => expect(steps).toEqual(["open", "reload"]));
    expect(sync.currentGeneration()).toBe(-1);
    loads.progress(begin("cycle-1"));
    loads.progress(end("old-cycle"));
    expect(sync.currentGeneration()).toBe(-1);
    loads.progress(end("cycle-1"));
    await pending;
    expect(steps).toEqual(["open", "reload", "projectInfo"]);
    expect(sync.currentGeneration()).toBe(1);

    const changedConfig = sync.ensure(
      2,
      "index.ts",
      () => {
        steps.push("open-after-config");
      },
      deadline(),
    );
    expect(sync.currentGeneration()).toBe(1);
    loads.progress(begin("cycle-2"));
    loads.progress(end("cycle-2"));
    await changedConfig;
    expect(sync.currentGeneration()).toBe(2);
    expect(steps).toEqual([
      "open",
      "reload",
      "projectInfo",
      "open-after-config",
      "reload",
      "projectInfo",
    ]);
    await expect(
      sync.ensure(1, "index.ts", () => {}, deadline()),
    ).rejects.toThrow("stale_source_generation");
  });

  it("ignores a cycle already active before the attempt and reuses a synchronized generation", async () => {
    const loads = createProjectLoadTracker();
    loads.progress(begin("old"));
    let reloads = 0;
    const sync = createSourceSynchronizer(
      async () => {
        reloads++;
      },
      async () => ({ configFileName: "tsconfig.json" }),
      loads,
    );
    const pending = sync.ensure(2, "index.ts", () => {}, deadline());
    loads.progress(end("old"));
    expect(sync.currentGeneration()).toBe(-1);
    loads.progress(begin("new"));
    loads.progress(end("new"));
    await pending;
    await sync.ensure(2, "other.ts", () => {}, deadline());
    expect(reloads).toBe(1);
  });

  it("does not advance generation on missing load cycle, failed project info, or process death", async () => {
    vi.useFakeTimers();
    try {
      const loads = createProjectLoadTracker();
      const sync = createSourceSynchronizer(
        async () => {},
        async () => ({ configFileName: "tsconfig.json" }),
        loads,
      );
      const timeout = sync.ensure(1, "index.ts", () => {}, deadline());
      const assertion = expect(timeout).rejects.toThrow("project_load_timeout");
      await vi.advanceTimersByTimeAsync(1_001);
      await assertion;
      expect(sync.currentGeneration()).toBe(-1);
    } finally {
      vi.useRealTimers();
    }

    const loads = createProjectLoadTracker();
    const sync = createSourceSynchronizer(
      async () => {},
      async () => ({ languageServiceDisabled: true }),
      loads,
    );
    const failed = sync.ensure(1, "index.ts", () => {}, deadline());
    loads.progress(begin("first"));
    loads.progress(end("first"));
    await expect(failed).rejects.toThrow("project_not_ready");
    expect(sync.currentGeneration()).toBe(-1);
    const stopped = sync.ensure(2, "index.ts", () => {}, deadline());
    loads.fail(new Error("language_server_stopped"));
    await expect(stopped).rejects.toThrow("language_server_stopped");
    expect(sync.currentGeneration()).toBe(-1);
  });
});
