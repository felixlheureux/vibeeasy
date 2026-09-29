import { describe, expect, it, vi } from "vitest";
import { GitManager } from "./git.js";

describe("GitManager checkpoint ancestry and remote durability", () => {
  it("treats a timed-out cold clone as an unknown hydration outcome", async () => {
    const sandbox = {
      mkdir: vi.fn(async () => {}),
      exec: vi.fn(async (argv: string[]) => ({
        output: async () =>
          argv[0] === "test"
            ? { exitCode: 1, stdout: "", stderr: "" }
            : { exitCode: -1, stdout: "", stderr: "", timedOut: true },
      })),
    };
    await expect(
      new GitManager().hydrateWorkspace(sandbox as never, {
        repository_full_name: "owner/repo",
        repository_id: 1,
        branch: "vibeeasy/dev",
      }),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(sandbox.exec).toHaveBeenCalledTimes(2);
  });

  it("pushes when remote is an ancestor and verifies remote durability", async () => {
    const git = new GitManager();
    const executedCommands: string[][] = [];

    const mockSandbox = {
      exec: vi.fn().mockImplementation((argv: string[]) => {
        executedCommands.push(argv);
        const cmdStr = argv.join(" ");

        if (cmdStr === "git branch --show-current") {
          return {
            status: async () => ({
              exitCode: 0,
              stdout: "vibeeasy/dev\n",
              stderr: "",
            }),
          };
        }
        if (cmdStr === "git status --porcelain") {
          return {
            status: async () => ({
              exitCode: 0,
              stdout: " M package.json\n",
              stderr: "",
            }),
          };
        }
        if (cmdStr === "git add -A") {
          return {
            status: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        if (cmdStr.startsWith("git -c user.name=VibeEasy Agent")) {
          return {
            status: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        if (cmdStr === "git rev-parse HEAD") {
          return {
            status: async () => ({
              exitCode: 0,
              stdout: "local_head_sha_12345\n",
              stderr: "",
            }),
          };
        }
        if (cmdStr === "git fetch origin vibeeasy/dev") {
          return {
            status: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        if (cmdStr === "git rev-parse FETCH_HEAD") {
          return {
            status: async () => ({
              exitCode: 0,
              stdout: "remote_sha_00000\n",
              stderr: "",
            }),
          };
        }
        if (
          cmdStr ===
          "git merge-base --is-ancestor remote_sha_00000 local_head_sha_12345"
        ) {
          return {
            status: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        if (cmdStr === "git push origin HEAD:vibeeasy/dev") {
          return {
            status: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        return {
          status: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }),
    };

    // For verification fetch and rev-parse, return the new local_head_sha_12345
    let fetchCount = 0;
    mockSandbox.exec = vi.fn().mockImplementation((argv: string[]) => {
      executedCommands.push(argv);
      const cmdStr = argv.join(" ");

      if (cmdStr === "git branch --show-current") {
        return {
          output: async () => ({
            exitCode: 0,
            stdout: "vibeeasy/dev\n",
            stderr: "",
          }),
        };
      }
      if (cmdStr === "git status --porcelain") {
        return {
          output: async () => ({
            exitCode: 0,
            stdout: " M package.json\n",
            stderr: "",
          }),
        };
      }
      if (cmdStr === "git add -A" || cmdStr.startsWith("git -c user.name")) {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (cmdStr === "git rev-parse HEAD") {
        return {
          output: async () => ({
            exitCode: 0,
            stdout: "local_head_sha_12345\n",
            stderr: "",
          }),
        };
      }
      if (cmdStr === "git fetch origin vibeeasy/dev") {
        fetchCount++;
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (cmdStr === "git rev-parse FETCH_HEAD") {
        // First fetch gives old remote, second fetch (durability verify) gives new local HEAD
        const sha =
          fetchCount === 1 ? "remote_sha_00000\n" : "local_head_sha_12345\n";
        return {
          output: async () => ({ exitCode: 0, stdout: sha, stderr: "" }),
        };
      }
      if (
        cmdStr ===
        "git merge-base --is-ancestor remote_sha_00000 local_head_sha_12345"
      ) {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (cmdStr === "git push origin HEAD:vibeeasy/dev") {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
    });

    const res = await git.checkpoint(mockSandbox as never);
    expect(res.commit_sha).toBe("local_head_sha_12345");
    expect(res.branch).toBe("vibeeasy/dev");

    // Must have checked ancestry and pushed
    expect(executedCommands.some((c) => c.includes("--is-ancestor"))).toBe(
      true,
    );
    expect(executedCommands.some((c) => c.includes("push"))).toBe(true);
  });

  it("fails-closed with conflict when remote has diverged", async () => {
    const git = new GitManager();

    const mockSandbox = {
      exec: vi.fn().mockImplementation((argv: string[]) => {
        const cmdStr = argv.join(" ");

        if (cmdStr === "git branch --show-current") {
          return {
            output: async () => ({
              exitCode: 0,
              stdout: "vibeeasy/dev\n",
              stderr: "",
            }),
          };
        }
        if (cmdStr === "git status --porcelain") {
          return {
            output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        if (cmdStr === "git rev-parse HEAD") {
          return {
            output: async () => ({
              exitCode: 0,
              stdout: "local_head_sha\n",
              stderr: "",
            }),
          };
        }
        if (cmdStr === "git fetch origin vibeeasy/dev") {
          return {
            output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          };
        }
        if (cmdStr === "git rev-parse FETCH_HEAD") {
          return {
            output: async () => ({
              exitCode: 0,
              stdout: "diverged_remote_sha\n",
              stderr: "",
            }),
          };
        }
        if (cmdStr.includes("--is-ancestor")) {
          // Ancestry check fails (exit code 1)
          return {
            output: async () => ({ exitCode: 1, stdout: "", stderr: "" }),
          };
        }
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }),
    };

    await expect(git.checkpoint(mockSandbox as never)).rejects.toThrow(
      "Checkpoint conflict: remote vibeeasy/dev branch has diverged",
    );
  });
});
