import { describe, it, expect, vi } from "vitest";
import { createApp } from "../../src/http/app.js";
import type { SandboxEnv } from "../../src/sandbox/runtime.js";

function createMockEnv(overrides?: Partial<SandboxEnv>): SandboxEnv {
  let devRunning = false;

  const mockSandbox = {
    setKeepAlive: vi.fn().mockResolvedValue(undefined),
    mkdir: async () => {},
    readFile: async (path: string) => {
      return { content: btoa("console.log('hello world');") };
    },
    writeFile: async (path: string, content: string) => {},
    listFiles: async (path: string) => {
      return {
        files: [
          { relativePath: "src/App.tsx", type: "file", size: 42 },
          { relativePath: "src", type: "directory", size: 0 },
        ],
      };
    },
    listProcesses: async () => {
      if (devRunning) {
        return [
          {
            id: "proc_dev_1",
            pid: 1001,
            state: "running" as const,
            cwd: "/workspace/app",
            command: ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"] as const,
            startedAt: new Date().toISOString(),
          },
        ];
      }
      return [];
    },
    getProcess: async (id: string) => {
      if (id === "proc_dev_1") {
        return {
          id,
          kill: async () => {
            devRunning = false;
          },
          logs: async () => ({
            getReader: () => {
              let done = false;
              return {
                read: async () => {
                  if (!done) {
                    done = true;
                    return {
                      value: {
                        type: "stdout",
                        data: new TextEncoder().encode("VITE v5 ready in 250ms\n"),
                      },
                      done: false,
                    };
                  }
                  return { value: undefined, done: true };
                },
                releaseLock: () => {},
              };
            },
          }),
        };
      }
      return null;
    },
    exec: async (cmd: string[]) => {
      if (cmd[0] === "test") {
        return {
          id: "proc_test",
          waitForPort: async () => {},
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (cmd[0] === "git" && cmd[1] === "branch") {
        return {
          id: "proc_git_branch",
          waitForPort: async () => {},
          output: async () => ({ exitCode: 0, stdout: "vibeeasy/dev\n", stderr: "" }),
        };
      }
      if (cmd[0] === "git" && cmd[1] === "rev-parse") {
        return {
          id: "proc_git_sha",
          waitForPort: async () => {},
          output: async () => ({ exitCode: 0, stdout: "abcdef123456\n", stderr: "" }),
        };
      }
      if (cmd[0] === "git" && cmd[1] === "status") {
        return {
          id: "proc_git_status",
          waitForPort: async () => {},
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      if (cmd[0] === "pnpm" && cmd[1] === "dev") {
        devRunning = true;
        return {
          id: "proc_dev_1",
          waitForPort: async () => {},
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
        };
      }
      return {
        id: "proc_cmd",
        waitForPort: async () => {},
        output: async () => ({ exitCode: 0, stdout: "executed ok\n", stderr: "" }),
      };
    },
    fetch: async () => new Response("proxied ok"),
    destroy: async () => {},
  };

  return {
    Sandbox: {} as any,
    sandboxFactory: () => mockSandbox as any,
    API_SECRET: "test-secret",
    SANDBOX_ACCESS_SECRET: "test-sandbox-secret",
    ...overrides,
  };
}

describe("Sandbox Bridge HTTP API", () => {
  it("responds to /health", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/health");

    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe("healthy");
  });

  it("enforces authentication on /v1/*", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123");

    expect(res.status).toBe(401);
  });

  it("fails closed with 500 when API_SECRET is unset", async () => {
    const env = createMockEnv({ API_SECRET: "" });
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123", {
      headers: { Authorization: "Bearer any" },
    });

    expect(res.status).toBe(500);
    const body = (await res.json()) as any;
    expect(body.error.code).toBe("INTERNAL_ERROR");
  });

  it("inspects workspace reality with valid auth", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123", {
      headers: { Authorization: "Bearer test-secret" },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.workspace.workspace_id).toBe("ws_123");
    expect(body.workspace.branch).toBe("vibeeasy/dev");
  });

  it("hydrates workspace from Git", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123/hydrate", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repository_full_name: "vibeeasy/test-app",
        branch: "vibeeasy/dev",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe("cold");
  });

  it("ensures workspace and dev server", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123/ensure", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repository_full_name: "vibeeasy/test-app",
        branch: "vibeeasy/dev",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.workspace.status).toBe("ready");
    expect(body.sandbox_url).toContain("/s/v1.");
  });

  it("executes command in workspace with argv", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123/exec", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        argv: ["pnpm", "test"],
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.exit_code).toBe(0);
    expect(body.stdout).toBe("executed ok\n");
  });

  it("reads and writes raw workspace files", async () => {
    const env = createMockEnv();
    const app = createApp(env);

    // Read file
    const readRes = await app.request("https://bridge/v1/workspaces/ws_123/file?path=src/App.tsx", {
      headers: { Authorization: "Bearer test-secret" },
    });
    expect(readRes.status).toBe(200);
    const text = await readRes.text();
    expect(text).toBe("console.log('hello world');");

    // Write file
    const writeRes = await app.request("https://bridge/v1/workspaces/ws_123/file?path=src/App.tsx", {
      method: "PUT",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/octet-stream",
      },
      body: "export default function App() {}",
    });
    expect(writeRes.status).toBe(200);

    // List files
    const listRes = await app.request("https://bridge/v1/workspaces/ws_123/files?path=src", {
      headers: { Authorization: "Bearer test-secret" },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as any;
    expect(listBody.files.length).toBeGreaterThan(0);
  });

  it("checkpoints workspace to Git", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123/checkpoint", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: "Save work",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.commit_sha).toBe("abcdef123456");
    expect(body.branch).toBe("vibeeasy/dev");
  });

  it("observes logs without waking container if stopped", async () => {
    const env = createMockEnv();
    const app = createApp(env);

    const res = await app.request("https://bridge/v1/workspaces/ws_123/logs", {
      headers: { Authorization: "Bearer test-secret" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe("not_running");
    expect(body.process_id).toBeNull();
  });

  it("destroys workspace", async () => {
    const env = createMockEnv();
    const app = createApp(env);

    const res = await app.request("https://bridge/v1/workspaces/ws_123/destroy", {
      method: "POST",
      headers: { Authorization: "Bearer test-secret" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe("stopped");
  });
});
