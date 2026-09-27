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
      output: async () => ({ stdout: "", stderr: "" }),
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
    expect(hydrate).toHaveBeenCalledWith(runtime, spec);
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

  it("uses a verified template restore without cloning or installing", async () => {
    const sha = "a".repeat(40);
    const runtime = sandbox();
    const launched: string[][] = [];
    runtime.readFile = vi.fn(async (path: string) => {
      if (path.endsWith(".vibeeasy-prepared.json"))
        return { content: "not-json" };
      if (path.endsWith("package.json")) return { content: '{"name":"app"}' };
      if (path.endsWith("pnpm-lock.yaml")) return { content: "lock" };
      throw new Error("File not found");
    });
    runtime.exec = vi.fn(async (argv: string[]) => {
      launched.push(argv);
      return {
        output: async () => ({
          exitCode: argv[0] === "test" && argv[1] === "-e" ? 1 : 0,
          stdout:
            argv[0] === "git" && argv[1] === "rev-parse"
              ? sha
              : argv[0] === "git" && argv[1] === "remote"
                ? `http://github.com/${spec.repository_full_name}.git`
                : "",
          stderr: "",
        }),
      };
    }) as never;
    const hydrate = vi.spyOn(GitManager.prototype, "hydrateWorkspace");
    const attach = vi
      .spyOn(GitManager.prototype, "attachRestoredTemplate")
      .mockResolvedValue(true);
    vi.spyOn(GitManager.prototype, "getHeadSha").mockResolvedValue(sha);
    const restoreTemplate = vi.fn(async () => ({
      status: "restored" as const,
    }));
    const result = await new WorkspaceManager(undefined, {
      restoreTemplate,
    }).prepare(
      runtime as never,
      {
        ...spec,
        template_snapshot: {
          backup_handle: { version: 1, id: crypto.randomUUID() },
          runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
        },
      },
      { dependencies: true },
    );
    expect(result.bootstrap_path).toBe("template");
    expect(restoreTemplate).toHaveBeenCalledOnce();
    expect(attach).toHaveBeenCalledOnce();
    expect(hydrate).not.toHaveBeenCalled();
    expect(launched.some((argv) => argv[0] === "pnpm")).toBe(false);
  });

  it("falls back to Git hydration and install after a missing template backup", async () => {
    const runtime = sandbox();
    const launched: string[][] = [];
    runtime.exec = vi.fn(async (argv: string[]) => {
      launched.push(argv);
      return {
        output: async () => ({
          exitCode: argv[0] === "test" && argv[1] === "-e" ? 1 : 0,
          stdout: "",
          stderr: "",
        }),
      };
    }) as never;
    const hydrate = vi
      .spyOn(GitManager.prototype, "hydrateWorkspace")
      .mockResolvedValue();
    const restoreTemplate = vi.fn(async () => ({
      status: "miss" as const,
      reason: "missing" as const,
    }));
    const result = await new WorkspaceManager(undefined, {
      restoreTemplate,
    }).prepare(
      runtime as never,
      {
        ...spec,
        template_snapshot: {
          backup_handle: { version: 1, id: crypto.randomUUID() },
          runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
        },
      },
      { dependencies: true },
    );
    expect(result.bootstrap_path).toBe("git_fallback");
    expect(hydrate).toHaveBeenCalledOnce();
    expect(launched.some((argv) => argv[0] === "pnpm")).toBe(true);
  });
});

describe("template Git attachment", () => {
  it("rejects source divergence from the generated Project branch", async () => {
    const commands: string[][] = [];
    const runtime = {
      exec: vi.fn(async (argv: string[]) => {
        commands.push(argv);
        return {
          output: async () => ({
            exitCode:
              argv[0] === "test"
                ? argv[1] === "-d" || argv[1] === "-f"
                  ? 0
                  : 1
                : argv[1] === "diff"
                  ? 1
                  : 0,
            stdout: "",
            stderr: "",
          }),
        };
      }),
    };
    expect(
      await new GitManager().attachRestoredTemplate(
        runtime as never,
        spec,
        "/workspace/.vibeeasy-template-bootstrap",
      ),
    ).toBe(false);
    expect(commands).toContainEqual([
      "git",
      "remote",
      "add",
      "origin",
      `http://github.com/${spec.repository_full_name}.git`,
    ]);
    expect(commands).toContainEqual(["git", "diff", "--quiet", "--exit-code"]);
  });
});
