import { describe, expect, it, vi } from "vitest";

const getSandbox = vi.hoisted(() => vi.fn());
vi.mock("@cloudflare/sandbox", () => ({
  getSandbox,
  BackupExpiredError: class BackupExpiredError extends Error {},
  BackupNotFoundError: class BackupNotFoundError extends Error {},
  BackupRestoreError: class BackupRestoreError extends Error {},
}));

import type { Env } from "../env.js";
import { createTemplatePublicationRuntime } from "./template-publication.js";

const sha = "a".repeat(40);
const id = "01994d36-38ac-7635-a046-dd1943b86d09";

function sandboxFixture(restoreSuccess = true, failAt?: "pnpm" | "backup") {
  const calls: string[][] = [];
  const destroy = vi.fn(async () => {});
  const build = {
    setOutboundByHost: vi.fn(async () => {}),
    destroy,
    createBackup: vi.fn(async () => {
      if (failAt === "backup") throw new Error("backup provider failed");
      return { id, dir: "/workspace/project" };
    }),
    exec: vi.fn(async (argv: string[]) => {
      calls.push(argv);
      const absent =
        argv[0] === "test" &&
        (argv[2]?.endsWith("/.git") ||
          argv[2]?.endsWith("/node_modules/.vite"));
      return {
        output: async () => ({
          exitCode: absent || (failAt === "pnpm" && argv[0] === "pnpm") ? 1 : 0,
          stdout: argv[1] === "rev-parse" ? sha : "",
          stderr: "",
          timedOut: false,
          truncated: false,
        }),
      };
    }),
  };
  const restore = {
    destroy,
    restoreBackup: vi.fn(async () => ({
      success: restoreSuccess,
      id,
      dir: "/workspace/project",
    })),
    exec: build.exec,
  };
  getSandbox.mockImplementation((_binding, name: string) =>
    name.startsWith("template-build-") ? build : restore,
  );
  return { build, restore, calls, destroy };
}

describe("template snapshot provider preparation", () => {
  it("uses exact source, sanitizes the tree and verifies a clean restore", async () => {
    const { build, calls, destroy } = sandboxFixture();
    const runtime = createTemplatePublicationRuntime(
      { VIBEEASY_ENVIRONMENT: "local" } as Env,
      async () => 123,
    );
    expect(await runtime.prepare("vibeeasy/starter", sha)).toEqual({
      backupHandle: { version: 1, id },
      runtimeCompatibilityVersion: 1,
    });
    expect(build.setOutboundByHost).toHaveBeenCalledWith(
      "github.com",
      "authenticatedGithub",
      { allowedRepository: "vibeeasy/starter", repositoryId: 123 },
    );
    expect(calls).toContainEqual(["git", "checkout", "--detach", sha]);
    expect(calls).toContainEqual([
      "rm",
      "-rf",
      "/workspace/project/.git",
      "/workspace/project/node_modules/.vite",
    ]);
    expect(build.createBackup).toHaveBeenCalledWith(
      expect.objectContaining({ excludes: [".git", "node_modules/.vite"] }),
    );
    expect(destroy).toHaveBeenCalledTimes(2);
  });

  it("fails closed when restore does not verify and cleans both sandboxes", async () => {
    const { destroy } = sandboxFixture(false);
    const runtime = createTemplatePublicationRuntime(
      { VIBEEASY_ENVIRONMENT: "local" } as Env,
      async () => 123,
    );
    await expect(runtime.prepare("vibeeasy/starter", sha)).rejects.toThrow(
      "restore verification failed",
    );
    expect(destroy).toHaveBeenCalledTimes(2);
  });

  it.each(["pnpm", "backup"] as const)(
    "does not publish after %s failure",
    async (failure) => {
      const { destroy } = sandboxFixture(true, failure);
      const runtime = createTemplatePublicationRuntime(
        { VIBEEASY_ENVIRONMENT: "local" } as Env,
        async () => 123,
      );
      await expect(runtime.prepare("vibeeasy/starter", sha)).rejects.toThrow();
      expect(destroy).toHaveBeenCalledTimes(2);
    },
  );
});
