import { it, expect } from "vitest";
import { SandboxProxyHandler } from "../../src/sandbox/proxy.js";
import type { WorkspaceStatusResult } from "../../src/sandbox/workspace.js";

it("forwards requests through sandbox fetch to port 5173", async () => {
  const state: WorkspaceStatusResult = {
    status: "ready",
    branch: "vibeeasy/dev",
    head_sha: "abc1234",
    dev_process_id: "proc_1",
    dev_process_pid: 1234,
    dev_process_port: 5173,
  };
  const seen: Request[] = [];
  const sandbox = {
    fetch: async (request: Request) => {
      expect(request).toBeInstanceOf(Request);
      expect(request.headers.get("x-vibeeasy-sandbox-port")).toBe("5173");
      expect(request.headers.get("x-vibeeasy-sandbox-proxy")).toBe("1");
      seen.push(request);
      return new Response("upstream ok");
    },
  };
  const proxy = new SandboxProxyHandler();
  const res = await proxy.handleProxyRequest(
    sandbox,
    state,
    new Request("https://bridge/s/token/@vite/client?x=1"),
    "/@vite/client?x=1",
    5173
  );

  expect(res.status).toBe(200);
  expect(await res.text()).toBe("upstream ok");
  expect(new URL(seen[0]!.url).pathname).toBe("/@vite/client");
  expect(new URL(seen[0]!.url).search).toBe("?x=1");
});

it("returns 503 if workspace is not ready", async () => {
  const state: WorkspaceStatusResult = {
    status: "cold",
    branch: "vibeeasy/dev",
    head_sha: null,
    dev_process_id: null,
    dev_process_pid: null,
    dev_process_port: null,
  };
  const sandbox = {
    fetch: async () => new Response("ok"),
  };
  const proxy = new SandboxProxyHandler();
  const res = await proxy.handleProxyRequest(
    sandbox,
    state,
    new Request("https://bridge/s/token/"),
    "/",
    5173
  );

  expect(res.status).toBe(503);
});
