import { describe, it, expect } from "vitest";
import { createApp } from "../../src/http/app.js";
import type { SandboxEnv } from "../../src/sandbox/runtime.js";

function createMockEnv(): SandboxEnv {
  const mockSandbox = {
    mkdir: async () => {},
    exec: async (cmd: string[]) => {
      if (cmd[0] === "test") {
        return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
      }
      if (cmd[0] === "git" && cmd[1] === "branch") {
        return { output: async () => ({ exitCode: 0, stdout: "vibeeasy/dev\n", stderr: "" }) };
      }
      if (cmd[0] === "git" && cmd[1] === "rev-parse") {
        return { output: async () => ({ exitCode: 0, stdout: "abcdef123456\n", stderr: "" }) };
      }
      if (cmd[0] === "git" && cmd[1] === "status") {
        return { output: async () => ({ exitCode: 0, stdout: "", stderr: "" }) };
      }
      if (cmd[0] === "pnpm" && cmd[1] === "dev") {
        return {
          id: "proc_dev_1",
          output: async () => ({ exitCode: 0, stdout: "", stderr: "" }),
          outputStream: () => ({
            getReader: () => {
              let done = false;
              return {
                read: async () => {
                  if (!done) {
                    done = true;
                    return { value: "ready Local: http://localhost:5173", done: false };
                  }
                  return { value: "", done: true };
                },
                releaseLock: () => {},
              };
            },
          }),
        };
      }
      return {
        id: "proc_1",
        output: async () => ({ exitCode: 0, stdout: "command output", stderr: "" }),
      };
    },
    getProcess: async (id: string) => {
      if (id === "proc_dev_1") {
        return { id, kill: async () => {} };
      }
      return null;
    },
    containerFetch: async () => new Response("proxied ok"),
  };

  return {
    Sandbox: {} as any,
    sandboxFactory: () => mockSandbox as any,
    API_SECRET: "test-secret",
    PREVIEW_SECRET: "test-preview-secret",
  };
}

describe("Sandbox Bridge HTTP API", () => {
  it("responds to /health", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/health");

    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe("healthy");
  });

  it("enforces authentication on /v1/*", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123");

    expect(res.status).toBe(401);
  });

  it("inspects workspace reality with valid auth", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123", {
      headers: { Authorization: "Bearer test-secret" },
    });

    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.workspace.workspace_id).toBe("ws_123");
    expect(body.workspace.branch).toBe("vibeeasy/dev");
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
        repository: "https://github.com/vibeeasy/test-app.git",
        branch: "vibeeasy/dev",
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.workspace.status).toBe("ready");
    expect(body.preview_url).toContain("/s/");
  });

  it("executes command in workspace", async () => {
    const env = createMockEnv();
    const app = createApp(env);
    const res = await app.request("https://bridge/v1/workspaces/ws_123/exec", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        command: "pnpm test",
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.exit_code).toBe(0);
    expect(body.stdout).toBe("command output");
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
    const body = await res.json() as any;
    expect(body.commit_sha).toBe("abcdef123456");
    expect(body.branch).toBe("vibeeasy/dev");
  });
});
