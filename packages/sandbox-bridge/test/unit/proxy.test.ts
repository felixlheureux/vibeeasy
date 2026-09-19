import { it, expect } from "vitest";
import { PreviewProxyHandler } from "../../src/proxy.js";
import type { FenceRecord } from "../../src/types.js";

it("forwards Vite base paths and rooted API requests through containerFetch", async () => {
  const fence = { status: "ready" } as FenceRecord;
  const seen: Request[] = [];
  const sandbox = {
    containerFetch: async (request: Request | string | URL, port?: number | RequestInit) => {
      expect(port).toBe(5173);
      expect(request).toBeInstanceOf(Request);
      seen.push(request as Request);
      return new Response("upstream");
    },
  };
  const proxy = new PreviewProxyHandler();
  await proxy.handleProxyRequest(sandbox, fence,
    new Request("https://bridge/p/token/@vite/client?x=1"), "/@vite/client");
  expect(new URL(seen[0].url).pathname).toBe("/p/token/@vite/client");
  expect(new URL(seen[0].url).search).toBe("?x=1");
  await proxy.handleProxyRequest(sandbox, fence,
    new Request("https://bridge/p/token/api/notes", {method:"POST", body:'{"title":"note"}'}), "/api/notes");
  expect(new URL(seen[1].url).pathname).toBe("/api/notes");
  expect(await seen[1].text()).toBe('{"title":"note"}');
  await proxy.handleProxyRequest(sandbox, fence,
    new Request("https://bridge/p/token/health"), "/health");
  expect(new URL(seen[2].url).pathname).toBe("/health");
});
