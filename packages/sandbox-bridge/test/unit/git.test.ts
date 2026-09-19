import { describe, it, expect } from "vitest";
import { GitManager } from "../../src/sandbox/git.js";

describe("GitManager unit tests", () => {
  it("checkpoints cleanly when status is clean", async () => {
    const executed: string[][] = [];
    const mockSandbox = {
      mkdir: async () => {},
      exec: async (cmd: string[]) => {
        executed.push(cmd);
        if (cmd[0] === "git" && cmd[1] === "branch") {
          return { output: async () => ({ exitCode: 0, stdout: "vibeeasy/dev\n", stderr: "" }) };
        }
        if (cmd[0] === "git" && cmd[1] === "status") {
          return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
        }
        if (cmd[0] === "git" && cmd[1] === "rev-parse") {
          return { output: async () => ({ exitCode: 0, stdout: "clean1234567890abcdef\n", stderr: "" }) };
        }
        return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
      },
    };

    const git = new GitManager();
    const result = await git.checkpoint(mockSandbox as any, "Clean checkpoint");
    expect(result.commit_sha).toBe("clean1234567890abcdef");
    expect(result.branch).toBe("vibeeasy/dev");
  });

  it("adds, commits, and pushes when working tree is dirty", async () => {
    const executed: string[][] = [];
    const mockSandbox = {
      mkdir: async () => {},
      exec: async (cmd: string[]) => {
        executed.push(cmd);
        if (cmd[0] === "git" && cmd[1] === "branch") {
          return { output: async () => ({ exitCode: 0, stdout: "vibeeasy/dev\n", stderr: "" }) };
        }
        if (cmd[0] === "git" && cmd[1] === "status") {
          return { output: async () => ({ exitCode: 0, stdout: " M src/App.tsx\n", stderr: "" }) };
        }
        if (cmd[0] === "git" && cmd[1] === "rev-parse") {
          return { output: async () => ({ exitCode: 0, stdout: "dirty1234567890abcdef\n", stderr: "" }) };
        }
        return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
      },
    };

    const git = new GitManager();
    const result = await git.checkpoint(mockSandbox as any, "Save feature");
    expect(result.commit_sha).toBe("dirty1234567890abcdef");
    expect(result.branch).toBe("vibeeasy/dev");

    // Verify git add, commit, and push were invoked
    const cmds = executed.map((c) => c.join(" "));
    expect(cmds.some((c) => c.includes("git add -A"))).toBe(true);
    expect(cmds.some((c) => c.includes("git commit -m Save feature"))).toBe(true);
    expect(cmds.some((c) => c.includes("git push origin HEAD:vibeeasy/dev"))).toBe(true);
  });

  it("fails checkpoint if git push fails", async () => {
    const mockSandbox = {
      mkdir: async () => {},
      exec: async (cmd: string[]) => {
        if (cmd[0] === "git" && cmd[1] === "branch") {
          return { output: async () => ({ exitCode: 0, stdout: "vibeeasy/dev\n", stderr: "" }) };
        }
        if (cmd[0] === "git" && cmd[1] === "status") {
          return { output: async () => ({ exitCode: 0, stdout: " M src/App.tsx\n", stderr: "" }) };
        }
        if (cmd.includes("push")) {
          return { output: async () => ({ exitCode: 1, stdout: "", stderr: "fatal: remote rejected" }) };
        }
        return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
      },
    };

    const git = new GitManager();
    await expect(git.checkpoint(mockSandbox as any, "Failed push")).rejects.toThrow(/Git push failed/);
  });
});
