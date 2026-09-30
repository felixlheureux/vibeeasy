import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../errors.js";
import { OperationDeadline } from "./deadlines.js";
import { GitManager } from "./git.js";

describe("GitManager checkpoint ancestry and remote durability", () => {
  it.each([
    ["unreadable", 1, `${"a".repeat(40)}\n`],
    ["malformed", 0, "not-a-sha\n"],
  ])(
    "rejects %s FETCH_HEAD after a successful fetch",
    async (_case, exitCode, stdout) => {
      const commands: string[] = [];
      const sandbox = {
        exec: vi.fn(async (argv: string[]) => {
          const command = argv.join(" ");
          commands.push(command);
          return {
            output: async () => ({
              exitCode: command === "git rev-parse FETCH_HEAD" ? exitCode : 0,
              stdout:
                command === "git rev-parse HEAD"
                  ? `${"a".repeat(40)}\n`
                  : command === "git rev-parse FETCH_HEAD"
                    ? stdout
                    : "",
              stderr: "",
            }),
          };
        }),
      };
      await expect(
        new GitManager().publishPreparedCheckpoint(
          sandbox as never,
          "a".repeat(40),
        ),
      ).rejects.toThrow("Remote checkpoint SHA could not be resolved");
      expect(commands.some((command) => command.startsWith("git push"))).toBe(
        false,
      );
    },
  );

  it("observes an exact remote SHA even when the first fetch already matched", async () => {
    let fetches = 0;
    const sandbox = {
      exec: vi.fn(async (argv: string[]) => {
        const command = argv.join(" ");
        if (command === "git fetch origin vibeeasy/dev") fetches++;
        return {
          output: async () => ({
            exitCode: 0,
            stdout: command.startsWith("git rev-parse")
              ? `${"a".repeat(40)}\n`
              : "",
            stderr: "",
          }),
        };
      }),
    };
    await expect(
      new GitManager().publishPreparedCheckpoint(
        sandbox as never,
        "a".repeat(40),
      ),
    ).resolves.toMatchObject({ commit_sha: "a".repeat(40) });
    expect(fetches).toBe(2);
  });

  it.each([true, false])(
    "reconciles a lost push response only when final remote observation is exact: %s",
    async (remoteCommitted) => {
      let fetches = 0;
      const sandbox = {
        exec: vi.fn(async (argv: string[]) => {
          const command = argv.join(" ");
          if (command === "git fetch origin vibeeasy/dev") fetches++;
          if (command.startsWith("git push"))
            throw new Error("push response lost");
          return {
            output: async () => ({
              exitCode: 0,
              stdout:
                command === "git rev-parse HEAD"
                  ? `${"a".repeat(40)}\n`
                  : command === "git rev-parse FETCH_HEAD"
                    ? `${(fetches === 1 || !remoteCommitted ? "b" : "a").repeat(40)}\n`
                    : "",
              stderr: "",
            }),
          };
        }),
      };
      const publication = new GitManager().publishPreparedCheckpoint(
        sandbox as never,
        "a".repeat(40),
      );
      if (remoteCommitted)
        await expect(publication).resolves.toMatchObject({
          commit_sha: "a".repeat(40),
        });
      else
        await expect(publication).rejects.toThrow(
          "Remote durability verification failed",
        );
      expect(fetches).toBe(2);
    },
  );
  it("treats a timed-out cold clone as an unknown hydration outcome", async () => {
    const commands: string[][] = [];
    const sandbox = {
      mkdir: vi.fn(async () => {}),
      exists: vi.fn(async () => ({ exists: false })),
      exec: vi.fn(async (argv: string[]) => {
        commands.push(argv);
        return {
          output: async () => ({
            exitCode: argv[0] === "rm" ? 0 : -1,
            stdout: "",
            stderr: "",
            timedOut: argv[0] !== "rm",
          }),
        };
      }),
    };
    const failure = await new GitManager()
      .hydrateWorkspace(sandbox as never, {
        repository_full_name: "owner/repo",
        repository_id: 1,
        branch: "vibeeasy/dev",
      })
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: "workspace.outcome_unknown" });
    expect(getDiagnosticContext(failure)).toMatchObject({
      git_operation: "clone",
      git_timed_out: "yes",
      configured_timeout_ms: 25_000,
      git_exit_code: -1,
    });
    expect(commands.some((argv) => argv.includes("clone"))).toBe(true);
  });

  it("does not launch a command with insufficient operation budget", async () => {
    const sandbox = {
      mkdir: vi.fn(async () => {}),
      exists: vi.fn(async () => ({ exists: false })),
      exec: vi.fn(),
    };
    const deadline = OperationDeadline.fromDeadline(Date.now() + 1000);
    await expect(
      new GitManager().hydrateWorkspace(
        sandbox as never,
        {
          repository_full_name: "owner/repo",
          repository_id: 1,
          branch: "vibeeasy/dev",
        },
        deadline,
      ),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(sandbox.exec).not.toHaveBeenCalled();
  });

  it("cleans only the reserved partial clone and refuses a nonempty target", async () => {
    const commands: string[][] = [];
    const sandbox = {
      mkdir: vi.fn(async () => {}),
      exists: vi.fn(async (path: string) => ({
        exists:
          path === "/workspace/.vibeeasy-project-clone" ||
          path === "/workspace/project",
      })),
      exec: vi.fn(async (argv: string[]) => {
        commands.push(argv);
        return {
          output: async () => ({
            exitCode: argv[0] === "rmdir" ? 1 : 0,
            stdout: "",
            stderr: "",
          }),
        };
      }),
    };
    await expect(
      new GitManager().hydrateWorkspace(sandbox as never, {
        repository_full_name: "owner/repo",
        repository_id: 1,
        branch: "vibeeasy/dev",
      }),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(commands[0]).toEqual([
      "rm",
      "-rf",
      "--",
      "/workspace/.vibeeasy-project-clone",
    ]);
    expect(commands[1]).toEqual(["rmdir", "/workspace/project"]);
    expect(commands).toHaveLength(2);
  });

  it("validates and promotes a fresh clone before accepting hydration", async () => {
    const commands: string[][] = [];
    const sandbox = {
      mkdir: vi.fn(async () => {}),
      exists: vi.fn(async () => ({ exists: false })),
      exec: vi.fn(async (argv: string[]) => {
        commands.push(argv);
        const joined = argv.join(" ");
        const stdout = joined.includes("--show-toplevel")
          ? commands.some((command) => command[0] === "mv")
            ? "/workspace/project\n"
            : "/workspace/.vibeeasy-project-clone\n"
          : joined.includes("--show-current")
            ? "vibeeasy/dev\n"
            : joined.includes("--is-inside-work-tree")
              ? "true\n"
              : joined.includes("HEAD^{commit}")
                ? "abc123\n"
                : joined.includes("refs/remotes/origin/")
                  ? "abc123\n"
                  : "";
        return { output: async () => ({ exitCode: 0, stdout, stderr: "" }) };
      }),
    };
    await new GitManager().hydrateWorkspace(sandbox as never, {
      repository_full_name: "owner/repo",
      repository_id: 1,
      branch: "vibeeasy/dev",
    });
    expect(commands.some((argv) => argv.includes("clone"))).toBe(true);
    expect(
      commands.some(
        (argv) => argv[0] === "mv" && argv.includes("/workspace/project"),
      ),
    ).toBe(true);
    expect(commands.at(-1)).toEqual([
      "git",
      "rev-parse",
      "--verify",
      "HEAD^{commit}",
    ]);
  });

  it.each([
    { state: "Z", code: 0, accepted: true },
    { state: "S", code: 0, accepted: false },
    { state: "Z", code: 1, accepted: false },
  ])(
    "converges a timed-out clone only with exit 0 and zombie-only group: %j",
    async ({ state, code, accepted }) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        let releaseClone: ((value: unknown) => void) | undefined;
        const commands: string[][] = [];
        const sandbox = {
          mkdir: vi.fn(async () => {}),
          exists: vi.fn(async () => ({ exists: false })),
          exec: vi.fn(async (argv: string[]) => {
            commands.push(argv);
            const joined = argv.join(" ");
            const stdout =
              argv[0] === "ps"
                ? `90 42 ${state}\n`
                : argv[0] === "cat"
                  ? `{"sid":"root","event":"version"}\n{"sid":"root","event":"atexit","code":${code}}\n{"sid":"child","event":"atexit","code":0}\n`
                  : joined.includes("--show-toplevel")
                    ? commands.some((command) => command[0] === "mv")
                      ? "/workspace/project\n"
                      : "/workspace/.vibeeasy-project-clone\n"
                    : joined.includes("--show-current")
                      ? "vibeeasy/dev\n"
                      : joined.includes("--is-inside-work-tree")
                        ? "true\n"
                        : joined.includes("rev-parse")
                          ? "abc123\n"
                          : "";
            return {
              pid: 42,
              output: () =>
                argv.includes("clone")
                  ? new Promise((resolve) => {
                      releaseClone = resolve;
                    })
                  : Promise.resolve({ exitCode: 0, stdout, stderr: "" }),
            };
          }),
        };
        const hydration = new GitManager().hydrateWorkspace(sandbox as never, {
          repository_full_name: "owner/repo",
          repository_id: 1,
          branch: "vibeeasy/dev",
        });
        for (let i = 0; i < 20 && !releaseClone; i++) await Promise.resolve();
        expect(releaseClone).toBeDefined();
        await vi.advanceTimersByTimeAsync(18_000);
        releaseClone?.({
          exitCode: -1,
          stdout: "",
          stderr: "",
          timedOut: true,
        });
        if (accepted) await hydration;
        else
          await expect(hydration).rejects.toMatchObject({
            code:
              code === 0
                ? "workspace.outcome_unknown"
                : "workspace.unavailable",
          });
        expect(commands.some((argv) => argv[0] === "ps")).toBe(true);
        expect(commands.some((argv) => argv[0] === "mv")).toBe(accepted);
        expect(commands.some((argv) => argv.includes("--porcelain"))).toBe(
          accepted,
        );
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("distinguishes a Git low-speed abort from a process timeout", async () => {
    const sandbox = {
      mkdir: vi.fn(async () => {}),
      exists: vi.fn(async () => ({ exists: false })),
      exec: vi.fn(async (argv: string[]) => ({
        output: async () => ({
          exitCode: argv[0] === "rm" ? 0 : 128,
          stdout: "",
          stderr:
            argv[0] === "rm"
              ? ""
              : "Operation too slow. Less than 1000 bytes/sec transferred",
        }),
      })),
    };
    const failure = await new GitManager()
      .hydrateWorkspace(sandbox as never, {
        repository_full_name: "owner/repo",
        repository_id: 1,
        branch: "vibeeasy/dev",
      })
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: "workspace.unavailable" });
    expect(getDiagnosticContext(failure)).toMatchObject({
      git_operation: "clone",
      provider_failure_kind: "git_low_speed_abort",
      git_timed_out: "no",
    });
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
            stdout: `${"a".repeat(40)}\n`,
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
          fetchCount === 1 ? `${"b".repeat(40)}\n` : `${"a".repeat(40)}\n`;
        return {
          output: async () => ({ exitCode: 0, stdout: sha, stderr: "" }),
        };
      }
      if (
        cmdStr ===
        `git merge-base --is-ancestor ${"b".repeat(40)} ${"a".repeat(40)}`
      ) {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (
        cmdStr === `git push origin ${"a".repeat(40)}:refs/heads/vibeeasy/dev`
      ) {
        return {
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
    });

    const preparedSha = await git.prepareLocalCheckpoint(mockSandbox as never);
    const res = await git.publishPreparedCheckpoint(
      mockSandbox as never,
      preparedSha,
    );
    expect(res.commit_sha).toBe("a".repeat(40));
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
              stdout: `${"a".repeat(40)}\n`,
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
              stdout: `${"b".repeat(40)}\n`,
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

    const preparedSha = await git.prepareLocalCheckpoint(mockSandbox as never);
    await expect(
      git.publishPreparedCheckpoint(mockSandbox as never, preparedSha),
    ).rejects.toThrow(
      "Checkpoint conflict: remote vibeeasy/dev branch has diverged",
    );
  });
});
