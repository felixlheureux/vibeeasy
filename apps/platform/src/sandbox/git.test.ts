import { describe, expect, it, vi } from "vitest";
import { GitManager } from "./git.js";
import type { CommandInput, CommandResult } from "./native-io.js";

const sha = "a".repeat(40),
  old = "b".repeat(40);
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
});
