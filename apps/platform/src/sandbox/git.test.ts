import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../errors.js";
import { OperationDeadline } from "./deadlines.js";
import { GitManager } from "./git.js";
import type { CommandInput, CommandResult } from "./native-io.js";

const sha = "a".repeat(40),
  old = "b".repeat(40);
const spec = {
  repository_full_name: "owner/repo",
  repository_id: 1,
  branch: "vibeeasy/dev",
};
function fixture(
  handler: (input: CommandInput) => Partial<CommandResult> = () => ({}),
) {
  const commands: CommandInput[] = [];
  const runCommand = vi.fn(async (input: CommandInput) => {
    commands.push(input);
    return {
      kind: "result" as const,
      exit_code: 0,
      stdout: "",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "completed" as const,
      ...handler(input),
    };
  });
  return {
    commands,
    runCommand,
    confirmPublication: vi.fn(async (_sourceSha: string) => {}),
    writeFile: vi.fn(async () => {}),
    mkdir: vi.fn(async () => {}),
    exists: vi.fn(async (_path: string) => ({ exists: false })),
  };
}
describe("native Git durability and hydration", () => {
  it.each([
    { exit_code: 1, stdout: `${sha}\n` },
    { exit_code: 0, stdout: "invalid" },
  ])(
    "rejects unreadable or malformed remote source before push: %j",
    async (reply) => {
      const sandbox = fixture(({ argv }) =>
        argv.join(" ") === "git rev-parse FETCH_HEAD"
          ? reply
          : { stdout: `${sha}\n` },
      );
      await expect(
        new GitManager().publishPreparedCheckpoint(sandbox as never, sha),
      ).rejects.toThrow("Remote checkpoint SHA could not be resolved");
      expect(sandbox.commands.some(({ argv }) => argv.includes("push"))).toBe(
        false,
      );
    },
  );
  it.each([true, false])(
    "reconciles lost push only with exact fresh remote source: %s",
    async (committed) => {
      let fetches = 0;
      const sandbox = fixture(({ argv }) => {
        const command = argv.join(" ");
        if (command === "git fetch origin vibeeasy/dev") fetches++;
        if (command.startsWith("git push"))
          throw new Error("push response lost");
        return {
          stdout:
            command === "git rev-parse HEAD"
              ? `${sha}\n`
              : command === "git rev-parse FETCH_HEAD"
                ? `${fetches > 1 && committed ? sha : old}\n`
                : "",
        };
      });
      const publication = new GitManager().publishPreparedCheckpoint(
        sandbox as never,
        sha,
      );
      if (committed)
        await expect(publication).resolves.toMatchObject({ commit_sha: sha });
      else
        await expect(publication).rejects.toThrow(
          "Remote durability verification failed",
        );
      expect(fetches).toBe(2);
      expect(sandbox.confirmPublication).toHaveBeenCalledTimes(
        committed ? 1 : 0,
      );
    },
  );
  it("observes durability twice even when remote already matches", async () => {
    const sandbox = fixture(({ argv }) => ({
      stdout: argv.includes("rev-parse") ? `${sha}\n` : "",
    }));
    await expect(
      new GitManager().publishPreparedCheckpoint(sandbox as never, sha),
    ).resolves.toMatchObject({ commit_sha: sha });
    expect(
      sandbox.commands.filter(({ argv }) => argv.includes("fetch")),
    ).toHaveLength(2);
  });
  it.each([
    "HEAD",
    "branch",
    "status",
    "fetch",
    "remote",
    "ancestry",
    "verify",
  ])(
    "blocks checkpoint publication after unknown %s observation",
    async (phase) => {
      let fetches = 0;
      const sandbox = fixture(({ argv }) => {
        if (argv.includes("fetch")) fetches++;
        const target =
          phase === "HEAD"
            ? argv.includes("HEAD")
            : phase === "branch"
              ? argv.includes("--show-current")
              : phase === "status"
                ? argv.includes("status")
                : phase === "fetch"
                  ? argv.includes("fetch")
                  : phase === "remote"
                    ? argv.includes("FETCH_HEAD")
                    : phase === "ancestry"
                      ? argv.includes("--is-ancestor")
                      : fetches === 2 && argv.includes("FETCH_HEAD");
        return {
          stdout: argv.includes("--show-current")
            ? "vibeeasy/dev"
            : argv.includes("HEAD")
              ? sha
              : argv.includes("FETCH_HEAD")
                ? old
                : "",
          execution_outcome: target ? "unknown" : "completed",
        };
      });
      const manager = new GitManager();
      const result = ["branch", "status"].includes(phase)
        ? manager.prepareLocalCheckpoint(sandbox as never)
        : manager.publishPreparedCheckpoint(sandbox as never, sha);
      await expect(result).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      if (phase !== "verify")
        expect(sandbox.commands.some(({ argv }) => argv.includes("push"))).toBe(
          false,
        );
    },
  );
  it("does not accept unknown hydrated remote source", async () => {
    const sandbox = fixture(() => ({
      stdout: sha,
      execution_outcome: "unknown",
    }));
    await expect(
      new GitManager().getHydratedRemoteSha(sandbox as never, spec.branch),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(sandbox.commands).toHaveLength(1);
  });

  it("rejects ancestry divergence without pushing", async () => {
    const sandbox = fixture(({ argv }) => ({
      exit_code: argv.includes("--is-ancestor") ? 1 : 0,
      stdout: argv.includes("HEAD")
        ? `${sha}\n`
        : argv.includes("FETCH_HEAD")
          ? `${old}\n`
          : "",
    }));
    await expect(
      new GitManager().publishPreparedCheckpoint(sandbox as never, sha),
    ).rejects.toThrow("has diverged");
    expect(sandbox.commands.some(({ argv }) => argv.includes("push"))).toBe(
      false,
    );
  });
  it("preserves unknown clone outcome even after group timeout cleanup", async () => {
    const sandbox = fixture(({ argv }) =>
      argv.includes("clone")
        ? { exit_code: -1, timed_out: true, execution_outcome: "unknown" }
        : {},
    );
    const failure = await new GitManager()
      .hydrateWorkspace(sandbox as never, spec)
      .catch((error) => error);
    expect(failure).toMatchObject({ code: "workspace.outcome_unknown" });
    expect(getDiagnosticContext(failure)).toMatchObject({
      git_operation: "clone",
      git_timed_out: "yes",
      configured_timeout_ms: 25000,
    });
  });
  it("does not launch without original deadline headroom", async () => {
    const sandbox = fixture();
    await expect(
      new GitManager().hydrateWorkspace(
        sandbox as never,
        spec,
        OperationDeadline.fromDeadline(Date.now() + 1000),
      ),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(sandbox.runCommand).not.toHaveBeenCalled();
  });
  it("cleans only clone staging and refuses a nonempty Project directory", async () => {
    const sandbox = fixture(({ argv }) => ({
      exit_code: argv[0] === "rmdir" ? 1 : 0,
    }));
    sandbox.exists.mockImplementation(async (path) => ({
      exists:
        path === "/workspace/.vibeeasy-project-clone" ||
        path === "/workspace/project",
    }));
    await expect(
      new GitManager().hydrateWorkspace(sandbox as never, spec),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(sandbox.commands.map(({ argv }) => argv)).toEqual([
      ["rm", "-rf", "--", "/workspace/.vibeeasy-project-clone"],
      ["rmdir", "/workspace/project"],
    ]);
  });
  it.each([
    { code: 0, unknown: false, accepted: true },
    { code: 0, unknown: true, accepted: false },
    { code: 1, unknown: false, accepted: false },
  ])(
    "promotes only a completed zero-exit clone; native Linux test owns zombie/live group distinction: %j",
    async ({ code, unknown, accepted }) => {
      let promoted = false;
      const sandbox = fixture(({ argv }) => {
        if (argv[0] === "mv") promoted = true;
        if (argv.includes("clone"))
          return {
            exit_code: code,
            execution_outcome: unknown ? "unknown" : "completed",
          };
        return {
          stdout: argv.includes("--show-toplevel")
            ? `${promoted ? "/workspace/project" : "/workspace/.vibeeasy-project-clone"}\n`
            : argv.includes("--show-current")
              ? "vibeeasy/dev\n"
              : argv.includes("--is-inside-work-tree")
                ? "true\n"
                : argv.includes("rev-parse")
                  ? `${sha}\n`
                  : "",
        };
      });
      const hydration = new GitManager().hydrateWorkspace(
        sandbox as never,
        spec,
      );
      if (accepted) await hydration;
      else
        await expect(hydration).rejects.toMatchObject({
          code: unknown ? "workspace.outcome_unknown" : "workspace.unavailable",
        });
      expect(promoted).toBe(accepted);
    },
  );
  it("classifies Git low-speed abort as a completed nonzero result", async () => {
    const sandbox = fixture(({ argv }) =>
      argv.includes("clone")
        ? {
            exit_code: 128,
            stderr: "Operation too slow. Less than 1000 bytes/sec transferred",
          }
        : {},
    );
    const failure = await new GitManager()
      .hydrateWorkspace(sandbox as never, spec)
      .catch((error) => error);
    expect(failure).toMatchObject({ code: "workspace.unavailable" });
    expect(getDiagnosticContext(failure)).toMatchObject({
      provider_failure_kind: "git_low_speed_abort",
      git_timed_out: "no",
    });
  });
});
