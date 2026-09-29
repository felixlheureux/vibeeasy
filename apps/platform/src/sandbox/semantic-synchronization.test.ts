import { describe, expect, it, vi } from "vitest";
import { createSourceSynchronizer } from "../../semantic/synchronization.mjs";

describe("semantic source synchronization", () => {
  it("waits for a project-info response after reload, even when progress starts later", async () => {
    let answer!: (value: unknown) => void;
    const response = new Promise<unknown>((resolve) => {
      answer = resolve;
    });
    const reload = vi.fn(async () => undefined);
    const projectInfo = vi.fn(() => response);
    const synchronizer = createSourceSynchronizer(reload, projectInfo);
    let completed = false;
    const pending = synchronizer
      .ensure(4, "/workspace/project/src/B.ts", 1000)
      .then(() => {
        completed = true;
      });
    await vi.waitFor(() => expect(projectInfo).toHaveBeenCalledOnce());
    expect(completed).toBe(false);
    expect(synchronizer.currentGeneration()).toBe(-1);
    answer({
      configFileName: "/workspace/project/tsconfig.json",
      languageServiceDisabled: false,
    });
    await pending;
    expect(synchronizer.currentGeneration()).toBe(4);
    expect(reload).toHaveBeenCalledOnce();
    await expect(
      synchronizer.ensure(3, "/workspace/project/src/B.ts", 1000),
    ).rejects.toThrow("stale_source_generation");
  });

  it("does not advance the generation on a failed readiness barrier", async () => {
    const synchronizer = createSourceSynchronizer(
      async () => undefined,
      async () => {
        throw new Error("project_load_timeout");
      },
    );
    await expect(
      synchronizer.ensure(2, "/workspace/project/src/B.ts", 1000),
    ).rejects.toThrow("project_load_timeout");
    expect(synchronizer.currentGeneration()).toBe(-1);
  });
});
