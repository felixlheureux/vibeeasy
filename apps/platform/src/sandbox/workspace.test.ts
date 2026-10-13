import { resolveRuntimeConfig } from "@vibeeasy/config";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import { observeDevelopmentReadiness } from "../ide/preview-readiness.js";
import { OperationDeadline } from "./deadlines.js";
import { GitManager, type WorkspaceSpec } from "./git.js";
import type { CommandInput, CommandReply, RoleRecord } from "./native-io.js";
import { DEV_SERVER_ARGV, PROJECT_DIR } from "./processes.js";
import {
  PREPARED_STATE_SCHEMA_VERSION,
  RUNTIME_COMPATIBILITY_VERSION,
  WorkspaceManager,
} from "./workspace.js";

const spec: WorkspaceSpec = {
  template: {
    versionId: "fixture-version",
    sourceRef: "fixture-source",
    bootstrapAllowed: true,
  },
  databaseEnabled: true,
  accountsEnabled: false,
  branch: "vibeeasy/dev",
};
const checkpointSpec: WorkspaceSpec = {
  ...spec,
  checkpoint: {
    record: {
      id: "fixture",
      dir: PROJECT_DIR,
      size: 1,
      sha256: "a".repeat(64),
      format: "tar+zstd/1" as const,
    },
    commitSha: "a".repeat(40),
  },
};
const EMPTY_FINGERPRINT =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const marker = (extra = {}) => ({
  runtime_generation: "generation",
  schema_version: PREPARED_STATE_SCHEMA_VERSION,
  runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
  template_source_ref: spec.template.sourceRef,
  template_version_id: spec.template.versionId,
  branch: spec.branch,
  dependencies: true,
  dependency_fingerprint: EMPTY_FINGERPRINT,
  local_d1_fingerprint: "",
  ...extra,
});
const bytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));
function sandbox(prepared?: object) {
  let role: RoleRecord | null = null;
  const events: string[] = [];
  return {
    events,
    admitSourceContinuity: vi.fn(async () => {}),
    establishSourceContinuity: vi.fn(async () => {}),
    inspectGeneration: vi.fn(async () => "generation"),
    observePreparedSource: vi.fn(async () =>
      prepared ? bytes(prepared) : null,
    ),
    exists: vi.fn(async () => ({ exists: false })),
    configureGitAccess: vi.fn(async () => {
      events.push("policy");
    }),
    mkdir: vi.fn(async () => {
      events.push("admission");
    }),
    readFile: vi.fn(async (path: string) =>
      path.endsWith("vibeeasy-initializing.json")
        ? bytes({ commitSha: "a".repeat(40) })
        : prepared
          ? bytes(prepared)
          : null,
    ),
    readSource: vi.fn(async () => null),
    removeFile: vi.fn(async () => {}),
    writeFile: vi.fn(async () => {
      events.push("marker");
    }),
    inspectRole: vi.fn(async () => role),
    stopRole: vi.fn(async () => {
      events.push("stop");
      role = null;
      return true;
    }),
    startRole: vi.fn(async (_role: string, input: CommandInput) => {
      events.push("start");
      role = {
        id: "dev",
        pid: 7,
        generation: "generation",
        state: "running",
        cwd: PROJECT_DIR,
        command: [...DEV_SERVER_ARGV],
        runtimeIdentity: input.runtimeIdentity,
      };
      return role;
    }),
    runCommand: vi.fn(async ({ argv }: CommandInput): Promise<CommandReply> => {
      if (argv.includes("install")) events.push("install");
      if (argv.includes("migrations")) events.push("migrate");
      return {
        kind: "result" as const,
        exit_code: argv[0] === "test" ? 1 : 0,
        stdout: argv[0] === "curl" ? "200" : "",
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: "completed" as const,
      };
    }),
    setRole(value: RoleRecord | null) {
      role = value;
    },
  };
}

describe("native prepared Project workspace", () => {
  it("starts/reuses only warm inputs without preparation, restore, install or migrations", async () => {
    const runtime = sandbox(marker());
    const command = runtime.runCommand.getMockImplementation();
    if (!command) throw Error("Missing command fixture");
    runtime.runCommand.mockImplementation(async (input) => {
      const result = await command(input);
      if (input.argv.join(" ").includes("test -d"))
        return { ...result, exit_code: 0 };
      return result;
    });
    const manager = new WorkspaceManager();
    const preparation = vi.spyOn(manager, "prepare");
    const first = await manager.startActiveDevelopmentProcess(
      runtime as never,
      spec,
      new OperationDeadline(30_000),
    );
    const second = await manager.startActiveDevelopmentProcess(
      runtime as never,
      spec,
      new OperationDeadline(30_000),
    );
    expect(first.dev_process_id).toBe(second.dev_process_id);
    expect(runtime.startRole).toHaveBeenCalledOnce();
    expect(runtime.events).toEqual(["start"]);
    expect(preparation).not.toHaveBeenCalled();
    expect(runtime.admitSourceContinuity).not.toHaveBeenCalled();
    expect(runtime.establishSourceContinuity).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    marker({ dependencies: false }),
    marker({ dependency_fingerprint: "a".repeat(64) }),
    marker({ local_d1_fingerprint: "a".repeat(64) }),
  ])(
    "refuses absent/stale prerequisites without preparing (%j)",
    async (prepared) => {
      const runtime = sandbox(prepared);
      await expect(
        new WorkspaceManager().startActiveDevelopmentProcess(
          runtime as never,
          spec,
          new OperationDeadline(30_000),
        ),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect(runtime.startRole).not.toHaveBeenCalled();
      expect(runtime.events).toEqual([]);
      expect(runtime.admitSourceContinuity).not.toHaveBeenCalled();
    },
  );
  beforeEach(() => vi.restoreAllMocks());

  it("observes active prepared source without starting a development process", async () => {
    const runtime = sandbox(
      marker({ dependencies: false, dependency_fingerprint: "" }),
    );
    expect(
      await new WorkspaceManager().inspect(runtime as never),
    ).toMatchObject({
      status: "ready",
      dev_process_id: null,
    });
    expect(runtime.events).toEqual([]);
    expect(runtime.runCommand).not.toHaveBeenCalled();
    expect(runtime.readFile).not.toHaveBeenCalled();
    expect(runtime.admitSourceContinuity).not.toHaveBeenCalled();
  });

  it.each([
    null,
    marker({ runtime_generation: "obsolete" }),
    marker({ schema_version: 1 }),
    marker({ branch: "other" }),
  ])(
    "never certifies missing or incompatible prepared evidence (%j)",
    async (prepared) => {
      const runtime = sandbox(prepared ?? undefined);
      expect(
        await new WorkspaceManager().inspect(runtime as never),
      ).toMatchObject({ status: "cold" });
      expect(runtime.events).toEqual([]);
    },
  );

  it("returns unknown observation without repair after a native failure", async () => {
    const runtime = sandbox(marker());
    runtime.observePreparedSource.mockRejectedValueOnce(
      new Error("private provider"),
    );
    expect(
      await new WorkspaceManager().inspect(runtime as never),
    ).toMatchObject({ status: "cold", observation_failed: true });
    expect(runtime.events).toEqual([]);
    expect(runtime.inspectRole).not.toHaveBeenCalled();
  });

  it("denies uncertain continuity before waking, quiescing, restoring or committing", async () => {
    const runtime = sandbox();
    runtime.admitSourceContinuity.mockRejectedValueOnce(
      new VibeEasyError("workspace.source_continuity_unknown", {
        cause: new Error("uncovered B"),
      }),
    );
    const recover = vi.fn(async () => checkpointSpec);
    await expect(
      new WorkspaceManager().prepareLocalCheckpoint(
        runtime as never,
        checkpointSpec,
        undefined,
        undefined,
        undefined,
        recover,
      ),
    ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    expect(runtime.events).toEqual([]);
    expect(runtime.readFile).not.toHaveBeenCalled();
    expect(runtime.stopRole).not.toHaveBeenCalled();
    expect(recover).not.toHaveBeenCalled();
  });

  it.each([
    { enabled: false, used: false },
    { enabled: true, used: false },
    { enabled: true, used: true },
    { enabled: false, used: true },
  ])(
    "applies the capability/source matrix ($enabled / $used) before D1 effects",
    async ({ enabled, used }) => {
      const runtime = sandbox();
      vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
      runtime.runCommand.mockImplementation(async ({ argv }) => ({
        kind: "result",
        exit_code:
          argv[0] === "test" && !argv[2]?.endsWith("wrangler.jsonc") ? 1 : 0,
        stdout: argv[0] === "node" ? (used ? "a".repeat(64) : "none") : "",
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: "completed",
      }));
      const restore = vi.fn(async () => {});
      const preparation = new WorkspaceManager().prepare(
        runtime as never,
        { ...checkpointSpec, databaseEnabled: enabled },
        {
          dependencies: true,
          restoreDevelopmentDb: restore,
        },
      );
      if (used && !enabled) {
        await expect(preparation).rejects.toMatchObject({
          code: "project.database_not_enabled",
          definition: { retry: "after_user_action" },
        });
        expect(restore).not.toHaveBeenCalled();
        expect(runtime.writeFile).not.toHaveBeenCalled();
      } else {
        await expect(preparation).resolves.toMatchObject({
          databaseUsed: used,
        });
      }
      expect(
        runtime.runCommand.mock.calls.filter(([input]) =>
          input.argv.includes("migrations"),
        ),
      ).toHaveLength(used && enabled ? 1 : 0);
      expect(runtime.startRole).not.toHaveBeenCalled();
    },
  );

  it("ordinary cold ensure prepares dependencies without launching or probing the app", async () => {
    const runtime = sandbox();
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(
      "a".repeat(40),
    );
    const result = await new WorkspaceManager().ensure(runtime as never, spec);
    expect(result).toMatchObject({
      status: "ready",
      dev_process_id: null,
      dev_process_pid: null,
      dev_process_port: null,
      timings_ms: { dev_server_ready_ms: 0 },
    });
    expect(runtime.writeFile).toHaveBeenCalledOnce();
    expect(runtime.startRole).not.toHaveBeenCalled();
    expect(
      runtime.runCommand.mock.calls.some(([input]) => input.argv[0] === "curl"),
    ).toBe(false);
  });

  it("preparation preserves a running auth role without requiring HTTP health", async () => {
    const runtime = sandbox(marker());
    runtime.setRole({
      id: "existing",
      pid: 7,
      generation: "generation",
      state: "running",
      cwd: PROJECT_DIR,
      command: [...DEV_SERVER_ARGV],
      runtimeIdentity: "auth-identity",
    });
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(
      "a".repeat(40),
    );
    expect(
      await new WorkspaceManager().ensure(runtime as never, spec),
    ).toMatchObject({
      status: "ready",
      dev_process_id: "existing",
      timings_ms: { dev_server_ready_ms: 0 },
    });
    expect(runtime.stopRole).not.toHaveBeenCalled();
    expect(runtime.startRole).not.toHaveBeenCalled();
    expect(
      runtime.runCommand.mock.calls.some(([input]) => input.argv[0] === "curl"),
    ).toBe(false);
  });

  it("passes the configured dashboard origin to initial and checkpoint-resumed development roles", async () => {
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(
      "a".repeat(40),
    );
    const runtime = sandbox(marker());
    const origin = "https://dash.vibeeasy.dev";
    const manager = new WorkspaceManager(undefined, origin);
    await manager.ensure(runtime as never, spec, {
      startDevelopmentProcess: true,
    });
    expect(runtime.startRole).toHaveBeenLastCalledWith(
      "dev",
      expect.objectContaining({
        env: expect.objectContaining({ VIBEEASY_DASHBOARD_ORIGIN: origin }),
      }),
    );
    await runtime.stopRole();
    await manager.resumeAfterCheckpoint(runtime as never, true);
    expect(runtime.startRole).toHaveBeenLastCalledWith(
      "dev",
      expect.objectContaining({
        env: expect.objectContaining({ VIBEEASY_DASHBOARD_ORIGIN: origin }),
      }),
    );
  });

  it("reuses exact auth inputs and restarts before readiness on secret, origin or capability changes", async () => {
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(
      "a".repeat(40),
    );
    const runtime = sandbox(marker());
    const manager = new WorkspaceManager();
    const auth = {
      secret: "s".repeat(43),
      origin: "https://canonical.preview.test",
      identity: "a".repeat(64),
    };
    await manager.ensure(runtime as never, spec, {
      auth,
      startDevelopmentProcess: true,
    });
    await manager.ensure(runtime as never, spec, {
      auth,
      startDevelopmentProcess: true,
    });
    expect(runtime.startRole).toHaveBeenCalledTimes(1);
    expect(runtime.startRole.mock.calls[0]?.[1].env).toMatchObject({
      BETTER_AUTH_SECRET: auth.secret,
      VIBEEASY_APP_ORIGIN: auth.origin,
    });
    expect(runtime.startRole.mock.calls[0]?.[1].env).not.toHaveProperty(
      "CLOUDFLARE_INCLUDE_PROCESS_ENV",
    );
    for (const replacement of [
      { ...auth, secret: "t".repeat(43), identity: "b".repeat(64) },
      {
        ...auth,
        origin: "https://changed.preview.test",
        identity: "c".repeat(64),
      },
      undefined,
    ]) {
      runtime.events.length = 0;
      await manager.ensure(runtime as never, spec, {
        auth: replacement,
        startDevelopmentProcess: true,
      });
      expect(runtime.events.indexOf("stop")).toBeLessThan(
        runtime.events.indexOf("start"),
      );
    }
    const env = runtime.startRole.mock.lastCall?.[1].env;
    expect(env).not.toHaveProperty("BETTER_AUTH_SECRET");
    expect(env).not.toHaveProperty("VIBEEASY_APP_ORIGIN");
    expect(env).not.toHaveProperty("CLOUDFLARE_INCLUDE_PROCESS_ENV");
    expect(runtime.writeFile).not.toHaveBeenCalled();
    for (const [input] of runtime.runCommand.mock.calls) {
      expect(input.env).not.toHaveProperty("BETTER_AUTH_SECRET");
    }
    await runtime.stopRole();
    await manager.resumeAfterCheckpoint(
      runtime as never,
      true,
      undefined,
      auth,
    );
    expect(runtime.startRole.mock.lastCall?.[1].env.BETTER_AUTH_SECRET).toBe(
      auth.secret,
    );
  });

  it("preserves uncertain physical admission without GitHub policy", async () => {
    const runtime = sandbox();
    const cause = new DOMException("aborted", "AbortError");
    runtime.mkdir.mockRejectedValueOnce(cause);
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    await expect(
      new WorkspaceManager().prepare(runtime as never, spec),
    ).rejects.toBe(cause);
    expect(runtime.events).toEqual([]);
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.readFile).not.toHaveBeenCalled();
  });

  it("uses matching preparation without hydration or redundant install", async () => {
    const runtime = sandbox(marker());
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    const result = await new WorkspaceManager().prepare(
      runtime as never,
      spec,
      { dependencies: true },
    );
    expect(result).toMatchObject({
      warm: true,
      devServerRestartRequired: false,
    });
    expect(runtime.events).toEqual(["admission"]);
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it("checkpoint requires explicit cold recovery and quiesces semantic writers before local commit", async () => {
    const cold = sandbox();
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    await expect(
      new WorkspaceManager().prepareLocalCheckpoint(cold as never, spec),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(hydrate).not.toHaveBeenCalled();
    const warm = sandbox(marker());
    vi.spyOn(
      GitManager.prototype,
      "prepareLocalCheckpoint",
    ).mockImplementationOnce(async () => {
      expect(warm.stopRole).toHaveBeenCalledWith(
        "semantic",
        expect.any(Number),
      );
      return "a".repeat(40);
    });
    await expect(
      new WorkspaceManager().prepareLocalCheckpoint(warm as never, spec),
    ).resolves.toMatchObject({ commitSha: "a".repeat(40) });
    expect(hydrate).not.toHaveBeenCalled();
  });

  it("recovers absent preparation from the exact pair before local capture", async () => {
    const runtime = sandbox();
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValue();
    const commit = vi
      .spyOn(GitManager.prototype, "prepareLocalCheckpoint")
      .mockResolvedValue("a".repeat(40));
    const recover = vi.fn(async () => checkpointSpec);
    const restore = vi.fn(async () => {});
    await expect(
      new WorkspaceManager().prepareLocalCheckpoint(
        runtime as never,
        spec,
        undefined,
        undefined,
        restore,
        recover,
      ),
    ).resolves.toMatchObject({ commitSha: "a".repeat(40), wasRunning: false });
    expect(recover).toHaveBeenCalledOnce();
    expect(hydrate).toHaveBeenCalledWith(runtime, checkpointSpec, undefined);
    expect(restore).toHaveBeenCalledWith("a".repeat(40), undefined);
    expect(commit).toHaveBeenCalledOnce();
    expect(runtime.startRole).not.toHaveBeenCalled();
  });

  it.each(["warm", "incompatible", "corrupt"])(
    "never selects recovery for %s prepared state",
    async (state) => {
      const runtime = sandbox(
        marker(state === "incompatible" ? { runtime_generation: "old" } : {}),
      );
      if (state === "corrupt")
        runtime.readFile.mockResolvedValueOnce(new TextEncoder().encode("{"));
      const recover = vi.fn(async () => checkpointSpec);
      const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
      vi.spyOn(
        GitManager.prototype,
        "prepareLocalCheckpoint",
      ).mockResolvedValue("a".repeat(40));
      const result = new WorkspaceManager().prepareLocalCheckpoint(
        runtime as never,
        spec,
        undefined,
        undefined,
        undefined,
        recover,
      );
      if (state === "warm")
        await expect(result).resolves.toMatchObject({
          commitSha: "a".repeat(40),
        });
      else
        await expect(result).rejects.toMatchObject({
          code: "workspace.unavailable",
        });
      expect(recover).not.toHaveBeenCalled();
      expect(hydrate).not.toHaveBeenCalled();
    },
  );

  it("preserves an existing checkout and local D1 when its preparation marker is absent", async () => {
    const runtime = sandbox();
    runtime.exists.mockResolvedValue({ exists: true });
    const recover = vi.fn(async () => checkpointSpec);
    const restore = vi.fn(async () => {});
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    await expect(
      new WorkspaceManager().prepareLocalCheckpoint(
        runtime as never,
        spec,
        undefined,
        undefined,
        restore,
        recover,
      ),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(recover).not.toHaveBeenCalled();
    expect(restore).not.toHaveBeenCalled();
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it.each(["dev inspection", "semantic stop"])(
    "fails checkpoint closed with semantic uncertainty after %s rejects",
    async (failure) => {
      const runtime = sandbox(marker());
      const cause = new Error(
        "Native supervision failed (role_identity_unknown)",
      );
      if (failure === "dev inspection")
        runtime.inspectRole.mockRejectedValueOnce(cause);
      else runtime.stopRole.mockRejectedValueOnce(cause);
      const commit = vi.spyOn(GitManager.prototype, "prepareLocalCheckpoint");
      const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
      await expect(
        new WorkspaceManager().prepareLocalCheckpoint(runtime as never, spec),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown", cause });
      expect(commit).not.toHaveBeenCalled();
      expect(hydrate).not.toHaveBeenCalled();
      if (failure === "dev inspection")
        expect(runtime.stopRole).not.toHaveBeenCalled();
      else expect(runtime.stopRole).toHaveBeenCalledOnce();
    },
  );

  it("reuses the canonical running role", async () => {
    const runtime = sandbox(marker());
    runtime.setRole({
      id: "existing",
      pid: 7,
      generation: "generation",
      state: "running",
      cwd: PROJECT_DIR,
      command: [...DEV_SERVER_ARGV],
    });
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(
      "a".repeat(40),
    );
    expect(
      (
        await new WorkspaceManager().ensure(runtime as never, spec, {
          startDevelopmentProcess: true,
        })
      ).dev_process_id,
    ).toBe("existing");
    expect(runtime.startRole).not.toHaveBeenCalled();
  });

  it("prepares cold source without starting the application", async () => {
    const runtime = sandbox();
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValue();
    await new WorkspaceManager().prepare(runtime as never, spec);
    expect(hydrate).toHaveBeenCalledOnce();
    expect(runtime.events).toEqual(["admission", "marker"]);
    expect(runtime.startRole).not.toHaveBeenCalled();
  });

  it("restores the observed exact source before marking preparation", async () => {
    const runtime = sandbox();
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    const restore = vi.fn(async (sha) => {
      expect(sha).toBe("a".repeat(40));
      expect(runtime.writeFile).not.toHaveBeenCalled();
      runtime.events.push("restore");
    });
    await new WorkspaceManager().prepare(runtime as never, checkpointSpec, {
      restoreDevelopmentDb: restore,
    });
    expect(runtime.events).toEqual(["admission", "restore", "marker"]);
  });

  it("leaves a failed restore unprepared", async () => {
    const runtime = sandbox();
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    await expect(
      new WorkspaceManager().prepare(runtime as never, checkpointSpec, {
        restoreDevelopmentDb: async () => {
          throw new Error("import failed");
        },
      }),
    ).rejects.toThrow("import failed");
    expect(runtime.writeFile).not.toHaveBeenCalled();
    expect(runtime.startRole).not.toHaveBeenCalled();
  });

  it.each(["template", "version", "malformed", "permission"])(
    "preserves working source on %s marker failure",
    async (failure) => {
      const runtime = sandbox(
        marker(
          failure === "template"
            ? { template_source_ref: "other-source" }
            : { runtime_compatibility_version: 1 },
        ),
      );
      if (failure === "malformed")
        runtime.readFile.mockResolvedValue(
          new TextEncoder().encode("not-json"),
        );
      if (failure === "permission")
        runtime.readFile.mockRejectedValue(
          new VibeEasyError("workspace.unavailable", {
            cause: new Error("permission denied"),
          }),
        );
      const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
      await expect(
        new WorkspaceManager().prepare(runtime as never, spec),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect(hydrate).not.toHaveBeenCalled();
      expect(runtime.writeFile).not.toHaveBeenCalled();
    },
  );

  it("retains uncertainty when the prepared marker connection breaks", async () => {
    const runtime = sandbox();
    const cause = new Error("lost RPC");
    runtime.readFile.mockRejectedValue(cause);
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    await expect(
      new WorkspaceManager().prepare(runtime as never, spec),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown", cause });
    expect(hydrate).not.toHaveBeenCalled();
  });

  it("rejects a prepared marker from a replaced physical generation", async () => {
    const runtime = sandbox(marker());
    runtime.inspectGeneration.mockResolvedValue("replacement");
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    await expect(
      new WorkspaceManager().prepare(runtime as never, spec),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(hydrate).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it("does not reset D1 in an arbitrary existing unprepared checkout", async () => {
    const runtime = sandbox();
    runtime.readFile.mockResolvedValue(null);
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    const restore = vi.fn();
    await expect(
      new WorkspaceManager().prepare(runtime as never, checkpointSpec, {
        restoreDevelopmentDb: restore,
      }),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(restore).not.toHaveBeenCalled();
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it("rejects a generation change during fresh readiness observation", async () => {
    const runtime = sandbox(marker());
    const observed = {
      ...runtime,
      observePrepared: vi.fn(async () => bytes(marker())),
    };
    runtime.inspectGeneration.mockResolvedValue("replacement");
    await expect(
      new WorkspaceManager().inspectReady(
        observed as never,
        spec,
        new OperationDeadline(10000),
      ),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.startRole).not.toHaveBeenCalled();
    expect(runtime.runCommand).not.toHaveBeenCalled();
  });

  it("installs changed dependencies with frozen lock and the configured bound", async () => {
    const runtime = sandbox(marker({ dependency_fingerprint: "stale" }));
    runtime.runCommand.mockImplementation(async ({ argv }) => ({
      kind: "result",
      exit_code: argv[2]?.endsWith("wrangler.jsonc") ? 1 : 0,
      stdout: "",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "completed",
    }));
    const config = resolveRuntimeConfig({
      workspace: { pnpmInstallTimeoutMs: 12345 },
    });
    expect(
      (
        await new WorkspaceManager(config).prepare(runtime as never, spec, {
          dependencies: true,
        })
      ).devServerRestartRequired,
    ).toBe(true);
    const install = runtime.runCommand.mock.calls.find(([input]) =>
      input.argv.includes("install"),
    )?.[0];
    expect(install).toMatchObject({
      argv: [
        "pnpm",
        "install",
        "--prefer-offline",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm/store",
      ],
      cwd: PROJECT_DIR,
    });
    expect((install?.deadlineMs ?? 0) - Date.now()).toBeLessThanOrEqual(12345);
  });

  it("does not publish preparation after unknown dependency execution", async () => {
    const runtime = sandbox();
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    runtime.runCommand.mockImplementation(async ({ argv }) => ({
      kind: "result",
      exit_code: argv.includes("install") ? -1 : 0,
      stdout: "",
      stderr: "",
      timed_out: argv.includes("install"),
      truncated: false,
      execution_outcome: argv.includes("install") ? "unknown" : "completed",
    }));
    await expect(
      new WorkspaceManager().prepare(runtime as never, spec, {
        dependencies: true,
      }),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.writeFile).not.toHaveBeenCalled();
  });

  it.each([
    "package",
    "modules",
    "install",
    "config",
    "fingerprint",
    "migration",
  ])("cannot certify preparation after exit-zero unknown %s", async (phase) => {
    const runtime = sandbox();
    vi.spyOn(GitManager.prototype, "hydrateWorkspace").mockResolvedValue();
    runtime.runCommand.mockImplementation(async ({ argv }) => {
      const target =
        phase === "package"
          ? argv[2]?.endsWith("package.json")
          : phase === "modules"
            ? argv.includes("-d")
            : phase === "install"
              ? argv.includes("install")
              : phase === "config"
                ? argv[2]?.endsWith("wrangler.jsonc")
                : phase === "fingerprint"
                  ? argv[0] === "node"
                  : argv.includes("migrations");
      return {
        kind: "result",
        exit_code: 0,
        stdout: "a".repeat(64),
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: target ? "unknown" : "completed",
      };
    });
    await expect(
      new WorkspaceManager().ensure(runtime as never, spec, {
        startDevelopmentProcess: true,
      }),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.writeFile).not.toHaveBeenCalled();
    expect(runtime.startRole).not.toHaveBeenCalled();
    if (["package", "modules"].includes(phase))
      expect(
        runtime.runCommand.mock.calls.some(([input]) =>
          input.argv.includes("install"),
        ),
      ).toBe(false);
  });

  it.each(["success", "prepare_only", "quiesce", "migration", "marker"])(
    "orders stop/migrate/marker/start with %s",
    async (failure) => {
      const runtime = sandbox(marker({ local_d1_fingerprint: "a".repeat(64) }));
      runtime.setRole({
        id: "old",
        pid: 9,
        generation: "generation",
        state: "running",
        cwd: PROJECT_DIR,
        command: [...DEV_SERVER_ARGV],
      });
      runtime.runCommand.mockImplementation(async ({ argv }) => {
        if (argv.includes("migrations")) runtime.events.push("migrate");
        return {
          kind: "result",
          exit_code:
            argv.includes("migrations") && failure === "migration" ? 1 : 0,
          stdout:
            argv[0] === "node"
              ? "b".repeat(64)
              : argv[0] === "curl"
                ? "200"
                : "",
          stderr: "",
          timed_out: false,
          truncated: false,
          execution_outcome: "completed",
        };
      });
      if (failure === "quiesce")
        runtime.stopRole.mockRejectedValue(new Error("stop failed"));
      if (failure === "marker")
        runtime.writeFile.mockRejectedValue(new Error("marker failed"));
      vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(
        "a".repeat(40),
      );
      const result = new WorkspaceManager().ensure(runtime as never, spec, {
        startDevelopmentProcess: failure !== "prepare_only",
      });
      if (failure === "prepare_only") {
        expect(await result).toMatchObject({
          status: "ready",
          dev_process_id: null,
        });
        expect(runtime.startRole).not.toHaveBeenCalled();
        expect(runtime.events).toEqual([
          "admission",
          "stop",
          "admission",
          "migrate",
          "marker",
        ]);
      } else if (failure === "success") {
        await result;
        expect(runtime.events).toEqual([
          "admission",
          "stop",
          "admission",
          "migrate",
          "marker",
          "start",
        ]);
      } else {
        await expect(result).rejects.toThrow();
        expect(runtime.startRole).not.toHaveBeenCalled();
        expect(runtime.events.includes("migrate")).toBe(failure !== "quiesce");
      }
    },
  );
});

it("projects unknown native evidence without HTTP probing or startup eligibility", async () => {
  const runtime = sandbox(marker());
  runtime.observePreparedSource.mockRejectedValueOnce(new Error("private"));
  const state = await new WorkspaceManager().inspect(runtime as never);
  const probe = vi.fn();
  expect(await observeDevelopmentReadiness(state, probe)).toEqual({
    workspace: { status: "cold" },
    development_process: { status: "unknown" },
    preview: { status: "unknown", reason: "observation_failed" },
    preview_start: { status: "unknown", reason: "observation_failed" },
  });
  expect(probe).not.toHaveBeenCalled();
});

it("does not reconcile ensure success from source readiness after the observed dev role disappears", async () => {
  const runtime = sandbox(marker());
  runtime.setRole({
    id: "dev",
    pid: 7,
    generation: "generation",
    state: "running",
    cwd: PROJECT_DIR,
    command: [...DEV_SERVER_ARGV],
  });
  runtime.inspectRole.mockResolvedValueOnce({
    id: "dev",
    pid: 7,
    generation: "generation",
    state: "running",
    cwd: PROJECT_DIR,
    command: [...DEV_SERVER_ARGV],
  });
  runtime.inspectRole.mockResolvedValueOnce(null);
  await expect(
    new WorkspaceManager().inspectReady(
      { ...runtime, observePrepared: async () => bytes(marker()) } as never,
      spec,
      new OperationDeadline(10000),
    ),
  ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
  expect(runtime.startRole).not.toHaveBeenCalled();
});

it("retains actual running process evidence when prepared source is unavailable", async () => {
  const runtime = sandbox();
  runtime.setRole({
    id: "dev",
    pid: 7,
    generation: "generation",
    state: "running",
    cwd: PROJECT_DIR,
    command: [...DEV_SERVER_ARGV],
  });
  const probe = vi.fn();
  expect(
    await observeDevelopmentReadiness(
      await new WorkspaceManager().inspect(runtime as never),
      probe,
    ),
  ).toEqual({
    workspace: { status: "cold" },
    development_process: { status: "running" },
    preview: { status: "unavailable", reason: "workspace_not_ready" },
    preview_start: { status: "unavailable", reason: "workspace_not_ready" },
  });
  expect(probe).not.toHaveBeenCalled();
  expect(runtime.startRole).not.toHaveBeenCalled();
});
