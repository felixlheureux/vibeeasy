import { describe, expect, it, vi } from "vitest";
import { GitManager, type WorkspaceSpec } from "./git.js";
import { WorkspaceManager } from "./workspace.js";

const spec: WorkspaceSpec = {
  repository_full_name: "vibeeasy/app-test",
  repository_id: 42,
  branch: "vibeeasy/dev",
};

function sandbox(marker?: object) {
  return {
    mkdir: vi.fn(async () => {}),
    readFile: vi.fn(async () => ({
      content: marker ? JSON.stringify(marker) : "not-json",
    })),
    writeFile: vi.fn(async () => {}),
    setOutboundByHost: vi.fn(async () => {}),
  };
}

describe("prepared workspace invariant", () => {
  it("uses a cheap warm path for a matching physical generation", async () => {
    const runtime = sandbox({
      repository: spec.repository_full_name,
      repository_id: spec.repository_id,
      branch: spec.branch,
      dependencies: true,
    });
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    const result = await new WorkspaceManager().prepare(runtime as never, spec);
    expect(result.warm).toBe(true);
    expect(runtime.setOutboundByHost).not.toHaveBeenCalled();
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it("rehydrates and marks a fresh physical generation", async () => {
    const runtime = sandbox();
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValueOnce();
    const result = await new WorkspaceManager().prepare(runtime as never, spec);
    expect(result.warm).toBe(false);
    expect(runtime.setOutboundByHost).toHaveBeenCalledOnce();
    expect(hydrate).toHaveBeenCalledWith(runtime, spec);
    expect(runtime.writeFile).toHaveBeenCalledOnce();
  });
});
