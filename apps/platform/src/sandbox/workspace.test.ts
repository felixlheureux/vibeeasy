import { resolveRuntimeConfig } from "@vibeeasy/config";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GitManager, type WorkspaceSpec } from "./git.js";
import {
  PREPARED_STATE_SCHEMA_VERSION,
  RUNTIME_COMPATIBILITY_VERSION,
  WorkspaceManager,
} from "./workspace.js";

const spec: WorkspaceSpec = {
  repository_full_name: "vibeeasy/project-test",
  repository_id: 42,
  branch: "vibeeasy/dev",
};

const EMPTY_FINGERPRINT =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

function sandbox(marker?: object) {
  return {
    mkdir: vi.fn(async () => {}),
    readFile: vi.fn(async (path: string) => {
      if (path.includes(".vibeeasy-prepared.json")) {
        return { content: marker ? JSON.stringify(marker) : "not-json" };
      }
      throw new Error("File not found");
    }),
    writeFile: vi.fn(async () => {}),
    setOutboundByHost: vi.fn(async () => {}),
    exec: vi.fn(async () => ({
      exitCode: 1,
      output: async () => ({ exitCode: 1, stdout: "", stderr: "" }),
    })),
  };
}

describe("prepared Project workspace invariant", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  it("uses a cheap warm path for a matching physical generation", async () => {
    const runtime = sandbox({
      schema_version: PREPARED_STATE_SCHEMA_VERSION,
      runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
      repository: spec.repository_full_name,
      repository_id: spec.repository_id,
      branch: spec.branch,
      dependencies: true,
      dependency_fingerprint: EMPTY_FINGERPRINT,
    });
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    const result = await new WorkspaceManager().prepare(
      runtime as never,
      spec,
      { dependencies: true },
    );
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
    expect(hydrate).toHaveBeenCalledWith(runtime, spec, undefined);
    expect(runtime.writeFile).toHaveBeenCalledOnce();
  });

  it("re-runs dependency install if fingerprint mismatches even when warm", async () => {
    const runtime = sandbox({
      schema_version: PREPARED_STATE_SCHEMA_VERSION,
      runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
      repository: spec.repository_full_name,
      repository_id: spec.repository_id,
      branch: spec.branch,
      dependencies: true,
      dependency_fingerprint: "stale-fingerprint-1234",
    });
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    runtime.exec = vi.fn(async (argv: string[]) => {
      if (
        argv[0] === "test" &&
        argv[1] === "-f" &&
        argv[2]?.endsWith("wrangler.jsonc")
      ) {
        return {
          output: async () => ({ exitCode: 1, stdout: "", stderr: "" }),
        };
      }
      if (argv[0] === "test" && argv[1] === "-f") {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (argv[0] === "test" && argv[1] === "-d") {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (argv[0] === "pnpm" && argv[1] === "install") {
        return {
          output: async () => ({
            exitCode: 0,
            stdout: "installed",
            stderr: "",
          }),
        };
      }
      return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
    }) as never;

    const config = resolveRuntimeConfig({
      workspace: { pnpmInstallTimeoutMs: 12_345 },
    });
    const result = await new WorkspaceManager(config).prepare(
      runtime as never,
      spec,
      { dependencies: true },
    );
    expect(result.warm).toBe(true);
    expect(result.git_hydrate_ms).toBe(0);
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.exec).toHaveBeenCalledWith(
      expect.arrayContaining(["pnpm", "install"]),
      expect.objectContaining({ timeout: 12_345 }),
    );
    expect(runtime.writeFile).toHaveBeenCalledWith(
      expect.stringContaining(".vibeeasy-prepared.json"),
      expect.stringContaining(EMPTY_FINGERPRINT),
      expect.anything(),
    );
  });

  it("hydrates Git and installs dependencies on a cold generation", async () => {
    const runtime = sandbox();
    runtime.readFile = vi.fn(async (path: string) => {
      if (path.endsWith(".vibeeasy-prepared.json"))
        return { content: "not-json" };
      if (path.endsWith("package.json")) return { content: "{}" };
      throw new Error("File not found");
    });
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValue();
    runtime.exec = vi.fn(async (argv: string[]) => ({
      output: async () => ({
        exitCode:
          argv[0] === "test" &&
          (argv[1] === "-d" || argv[2]?.endsWith("wrangler.jsonc"))
            ? 1
            : 0,
        stdout: "",
        stderr: "",
      }),
    })) as never;
    const result = await new WorkspaceManager().prepare(
      runtime as never,
      spec,
      {
        dependencies: true,
      },
    );
    expect(result.warm).toBe(false);
    expect(hydrate).toHaveBeenCalledOnce();
    expect(runtime.exec).toHaveBeenCalledWith(
      [
        "pnpm",
        "install",
        "--prefer-offline",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm/store",
      ],
      expect.objectContaining({ cwd: "/workspace/project" }),
    );
  });

  it("does not mark a generation prepared after a timed-out dependency install", async () => {
    const runtime = sandbox();
    runtime.readFile = vi.fn(async (path: string) => {
      if (path.endsWith(".vibeeasy-prepared.json"))
        return { content: "not-json" };
      if (path.endsWith("package.json")) return { content: "{}" };
      throw new Error("File not found");
    });
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    runtime.exec = vi.fn(async (argv: string[]) => ({
      output: async () => ({
        exitCode:
          argv[0] === "pnpm"
            ? -1
            : argv[0] === "test" && argv[1] === "-d"
              ? 1
              : 0,
        stdout: "",
        stderr: "",
        timedOut: argv[0] === "pnpm",
      }),
    })) as never;
    await expect(
      new WorkspaceManager().prepare(runtime as never, spec, {
        dependencies: true,
      }),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it("rehydrates when the prepared marker belongs to another repository", async () => {
    const runtime = sandbox({
      schema_version: PREPARED_STATE_SCHEMA_VERSION,
      runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
      repository: "another/project",
      repository_id: spec.repository_id,
      branch: spec.branch,
      dependencies: true,
      dependency_fingerprint: EMPTY_FINGERPRINT,
    });
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValue();
    const result = await new WorkspaceManager().prepare(runtime as never, spec);
    expect(result.warm).toBe(false);
    expect(hydrate).toHaveBeenCalledOnce();
  });

  it("applies a changed migration before replacing the prepared marker", async () => {
    const runtime = sandbox({
      schema_version: PREPARED_STATE_SCHEMA_VERSION,
      runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
      repository: spec.repository_full_name,
      repository_id: spec.repository_id,
      branch: spec.branch,
      dependencies: true,
      dependency_fingerprint: EMPTY_FINGERPRINT,
      local_d1_fingerprint: "a".repeat(64),
    });
    runtime.readFile = vi.fn(async (path: string) => {
      if (path.endsWith("wrangler.jsonc")) return { content: "{}" };
      if (path.endsWith(".vibeeasy-prepared.json")) {
        return {
          content: JSON.stringify({
            schema_version: PREPARED_STATE_SCHEMA_VERSION,
            runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
            repository: spec.repository_full_name,
            repository_id: spec.repository_id,
            branch: spec.branch,
            dependencies: true,
            dependency_fingerprint: EMPTY_FINGERPRINT,
            local_d1_fingerprint: "a".repeat(64),
          }),
        };
      }
      throw new Error("File not found");
    });
    runtime.exec = vi.fn(async (argv: string[]) => ({
      output: async () => ({
        exitCode:
          argv[0] === "test" && argv[2]?.endsWith("wrangler.jsonc")
            ? 0
            : argv[0] === "test"
              ? 1
              : 0,
        stdout: argv[0] === "node" ? "b".repeat(64) : "",
        stderr: "",
      }),
    })) as never;
    const result = await new WorkspaceManager().prepare(
      runtime as never,
      spec,
      {
        dependencies: true,
      },
    );
    expect(result.warm).toBe(true);
    const commands = runtime.exec.mock.calls as unknown as [string[]][];
    expect(
      commands.some(([argv]) => argv[0] === "pnpm" && argv[1] === "install"),
    ).toBe(false);
    expect(
      commands.some(
        ([argv]) => argv.includes("migrations") && argv.includes("--local"),
      ),
    ).toBe(true);
    expect(runtime.writeFile).toHaveBeenCalledWith(
      expect.stringContaining(".vibeeasy-prepared.json"),
      expect.stringContaining("b".repeat(64)),
      expect.anything(),
    );
  });
});
