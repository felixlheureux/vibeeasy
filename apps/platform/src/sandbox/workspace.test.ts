import { resolveRuntimeConfig } from "@vibeeasy/config";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../errors.js";
import { GitManager, type WorkspaceSpec } from "./git.js";
import { DEV_SERVER_ARGV, PROJECT_DIR } from "./processes.js";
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
    configureGitAccess: vi.fn(async () => {}),
    listProcesses: vi.fn(async () => []),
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
  it("reports aborted control admission as unavailable before source or caller work", async () => {
    const runtime = sandbox();
    const aborted = new DOMException("The operation was aborted", "AbortError");
    runtime.mkdir.mockRejectedValueOnce(aborted);
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    const failure = await new WorkspaceManager()
      .prepare(runtime as never, spec)
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({
      code: "workspace.unavailable",
      cause: aborted,
    });
    expect(getDiagnosticContext(failure)).toMatchObject({
      provider: "cloudflare",
      provider_operation: "sandbox.mkdir",
      phase: "workspace_prepare.container_admission",
    });
    expect(runtime.mkdir).toHaveBeenCalledOnce();
    expect(runtime.readFile).not.toHaveBeenCalled();
    expect(runtime.exec).not.toHaveBeenCalled();
    expect(hydrate).not.toHaveBeenCalled();
  });

  it("does not reclassify unrelated admission errors", async () => {
    const runtime = sandbox();
    const failure = new Error("unexpected implementation failure");
    runtime.mkdir.mockRejectedValueOnce(failure);
    await expect(
      new WorkspaceManager().prepare(runtime as never, spec),
    ).rejects.toBe(failure);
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
    expect(result.devServerRestartRequired).toBe(false);
    expect(runtime.configureGitAccess).toHaveBeenCalledExactlyOnceWith({
      allowedRepository: spec.repository_full_name,
      repositoryId: spec.repository_id,
    });
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it("reuses the canonical running process when runtime fingerprints are unchanged", async () => {
    const runtime = sandbox({
      schema_version: PREPARED_STATE_SCHEMA_VERSION,
      runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
      repository: spec.repository_full_name,
      repository_id: spec.repository_id,
      branch: spec.branch,
      dependencies: true,
      dependency_fingerprint: EMPTY_FINGERPRINT,
    });
    runtime.listProcesses = vi.fn(async () => [
      {
        id: "existing-dev",
        pid: 7,
        state: "running",
        cwd: PROJECT_DIR,
        command: [...DEV_SERVER_ARGV],
      },
    ]) as never;
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue("sha");
    const result = await new WorkspaceManager().ensure(runtime as never, spec);
    expect(result.dev_process_id).toBe("existing-dev");
    expect(runtime.exec).not.toHaveBeenCalledWith(
      [...DEV_SERVER_ARGV],
      expect.anything(),
    );
  });

  it("rehydrates and marks a fresh physical generation", async () => {
    const runtime = sandbox();
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValueOnce();
    const result = await new WorkspaceManager().prepare(runtime as never, spec);
    expect(result.warm).toBe(false);
    expect(runtime.configureGitAccess).toHaveBeenCalledOnce();
    expect(hydrate).toHaveBeenCalledWith(runtime, spec, undefined);
    expect(runtime.writeFile).toHaveBeenCalledOnce();
  });

  it("selects DB recovery after remote Git observation and before marking a fresh generation prepared", async () => {
    const runtime = sandbox();
    const sha = "a".repeat(40);
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    vi.spyOn(GitManager.prototype, "getHydratedRemoteSha").mockResolvedValue(
      sha,
    );
    const restore = vi.fn(async (observed: string) => {
      expect(observed).toBe(sha);
      expect(runtime.writeFile).not.toHaveBeenCalled();
    });
    await new WorkspaceManager().prepare(runtime as never, spec, {
      restoreDevelopmentDb: restore,
    });
    expect(restore).toHaveBeenCalledOnce();
    expect(runtime.writeFile).toHaveBeenCalledOnce();
  });

  it("leaves a failed restore unprepared so the next attempt can start from a clean DB", async () => {
    const runtime = sandbox();
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    vi.spyOn(GitManager.prototype, "getHydratedRemoteSha").mockResolvedValue(
      "a".repeat(40),
    );
    const restore = vi
      .fn()
      .mockRejectedValueOnce(new Error("import failed"))
      .mockResolvedValueOnce(undefined);
    const manager = new WorkspaceManager();
    await expect(
      manager.prepare(runtime as never, spec, {
        restoreDevelopmentDb: restore,
      }),
    ).rejects.toThrow("import failed");
    expect(runtime.writeFile).not.toHaveBeenCalled();
    await manager.prepare(runtime as never, spec, {
      restoreDevelopmentDb: restore,
    });
    expect(restore).toHaveBeenCalledTimes(2);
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
    expect(result.devServerRestartRequired).toBe(true);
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
    expect(result.devServerRestartRequired).toBe(true);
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
    expect(result.devServerRestartRequired).toBe(true);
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

  it("quiesces the canonical server before changed D1 migrations and starts a fresh one", async () => {
    const events: string[] = [];
    const running = {
      id: "old-dev",
      pid: 9,
      state: "running",
      cwd: PROJECT_DIR,
      command: [...DEV_SERVER_ARGV],
    };
    let live = true;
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
    runtime.listProcesses = vi.fn(async () => (live ? [running] : [])) as never;
    const exec = vi.fn(async (argv: string[]) => {
      if (argv[0] === "node" && argv[2]?.includes("process.kill(-pid")) {
        events.push("stop group");
        live = false;
      }
      if (argv.includes("migrations")) events.push("migrate");
      if (argv[0] === "pnpm" && argv[1] === "dev") {
        events.push("start");
        return {
          id: "new-dev",
          waitForPort: async () => {},
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      return {
        output: async () => ({
          exitCode: 0,
          stdout:
            argv[0] === "node" && !argv[2]?.includes("process.kill(-pid")
              ? "b".repeat(64)
              : "",
          stderr: "",
        }),
      };
    });
    const target = { ...runtime, exec };
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue("sha");
    const result = await new WorkspaceManager().ensure(target as never, spec);
    expect(result.dev_process_id).toBe("new-dev");
    expect(events).toEqual(["stop group", "migrate", "start"]);
  });

  it.each(["quiesce", "migration", "marker"] as const)(
    "does not publish readiness or restart after %s failure",
    async (failure) => {
      const running = {
        id: "old-dev",
        pid: 9,
        state: "running",
        cwd: PROJECT_DIR,
        command: [...DEV_SERVER_ARGV],
      };
      let live = true;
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
      runtime.listProcesses = vi.fn(async () =>
        live ? [running] : [],
      ) as never;
      const exec = vi.fn(async (argv: string[]) => {
        const stoppingGroup =
          argv[0] === "node" && argv[2]?.includes("process.kill(-pid");
        if (stoppingGroup && failure !== "quiesce") live = false;
        return {
          output: async () => ({
            exitCode:
              (stoppingGroup && failure === "quiesce") ||
              (argv.includes("migrations") && failure === "migration")
                ? 1
                : 0,
            stdout: argv[0] === "node" && !stoppingGroup ? "b".repeat(64) : "",
            stderr: "",
          }),
        };
      });
      const target = { ...runtime, exec };
      if (failure === "marker") {
        target.writeFile.mockRejectedValueOnce(
          new Error("marker write failed"),
        );
      }
      await expect(
        new WorkspaceManager().ensure(target as never, spec),
      ).rejects.toThrow();
      const commands = exec.mock.calls.map(([argv]) => argv);
      expect(
        commands.some((argv) => argv[0] === "pnpm" && argv[1] === "dev"),
      ).toBe(false);
      if (failure === "marker") {
        expect(runtime.writeFile).toHaveBeenCalledOnce();
      } else {
        expect(runtime.writeFile).not.toHaveBeenCalled();
      }
      expect(commands.some((argv) => argv.includes("migrations"))).toBe(
        failure !== "quiesce",
      );
    },
  );
});
