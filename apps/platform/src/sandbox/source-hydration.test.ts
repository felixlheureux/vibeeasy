import { describe, expect, it, vi } from "vitest";
import type { WorkspaceSource } from "../ide/runtime.js";
import {
  STARTER_SOURCE_REF,
  STARTER_VERSION_ID,
} from "../projects/templates/registry.js";
import { GitManager } from "./git.js";

const sha = "a".repeat(40);
const source: WorkspaceSource = {
  databaseEnabled: true,
  accountsEnabled: false,
  branch: "vibeeasy/dev",
  template: {
    versionId: STARTER_VERSION_ID,
    sourceRef: STARTER_SOURCE_REF,
    bootstrapAllowed: false,
  },
  checkpoint: {
    commitSha: sha,
    record: {
      id: crypto.randomUUID(),
      dir: "/workspace/project",
      size: 1,
      sha256: "b".repeat(64),
      format: "tar+zstd/1",
    },
  },
};
function fixture(exists = false) {
  return {
    exists: vi.fn(async () => ({ exists })),
    restoreSource: vi.fn(async () => {}),
    verifySource: vi.fn(async () => {}),
    writeFile: vi.fn(async () => {}),
    configureGitAccess: vi.fn(() => {
      throw Error("GitHub forbidden");
    }),
    runCommand: vi.fn(() => {
      throw Error("Remote Git forbidden");
    }),
  };
}
describe("internal source hydration", () => {
  it("restores only the recorded checkpoint without GitHub or a repository selector", async () => {
    const sandbox = fixture();
    await new GitManager().hydrateWorkspace(sandbox as never, source);
    expect(sandbox.restoreSource).toHaveBeenCalledWith(
      source.checkpoint?.record,
      sha,
      expect.any(Number),
    );
    expect(sandbox.configureGitAccess).not.toHaveBeenCalled();
    expect(sandbox.runCommand).not.toHaveBeenCalled();
  });
  it("inspects an intact checkout after lost restore acknowledgement without another mutation", async () => {
    const sandbox = fixture(true);
    await new GitManager().hydrateWorkspace(sandbox as never, source);
    expect(sandbox.verifySource).toHaveBeenCalledWith(sha, expect.any(Number));
    expect(sandbox.restoreSource).not.toHaveBeenCalled();
  });
  it.each([false, true])(
    "fails closed on corrupt recorded or existing source: existing=%s",
    async (exists) => {
      const sandbox = fixture(exists);
      sandbox.restoreSource.mockRejectedValue(Error("corrupt source"));
      sandbox.verifySource.mockRejectedValue(Error("corrupt source"));
      await expect(
        new GitManager().hydrateWorkspace(sandbox as never, source),
      ).rejects.toThrow("corrupt source");
      expect(sandbox.writeFile).not.toHaveBeenCalled();
      expect(sandbox.configureGitAccess).not.toHaveBeenCalled();
      expect(sandbox.runCommand).not.toHaveBeenCalled();
    },
  );
});
