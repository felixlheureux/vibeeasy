import { describe, expect, it, vi } from "vitest";
import { GitManager } from "./git.js";
import type { CommandInput, CommandResult } from "./native-io.js";

const sha = "a".repeat(40);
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
    writeFile: vi.fn(async () => {}),
    mkdir: vi.fn(async () => {}),
    exists: vi.fn(async (_path: string) => ({ exists: false })),
  };
}
describe("local Git checkpoint observations", () => {
  it.each(["HEAD", "branch", "status"])(
    "rejects unknown local %s observation",
    async (phase) => {
      const sandbox = fixture(({ argv }) => {
        const target =
          phase === "HEAD"
            ? argv.includes("HEAD")
            : phase === "branch"
              ? argv.includes("--show-current")
              : argv.includes("status");
        return {
          stdout: argv.includes("--show-current")
            ? "vibeeasy/dev"
            : argv.includes("HEAD")
              ? sha
              : "",
          execution_outcome: target ? "unknown" : "completed",
        };
      });
      const manager = new GitManager();
      const result =
        phase === "HEAD"
          ? manager.getHeadSha(sandbox as never)
          : manager.prepareLocalCheckpoint(sandbox as never);
      await expect(result).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      expect(sandbox.commands.some(({ argv }) => argv.includes("push"))).toBe(
        false,
      );
    },
  );
});
