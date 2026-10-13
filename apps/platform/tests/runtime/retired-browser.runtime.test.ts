import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";
import { createApiApp } from "../../src/http/api.js";

it("retired REST browser endpoints return 404 before authorization, database or runtime access", async () => {
  const invoke = vi.fn(() => {
    throw new Error("Retired browser route contacted a capability");
  });
  const bindings = {
    ...env,
    AUTH: { fetch: invoke, validateToken: invoke },
    HYPERDRIVE: {
      get connectionString() {
        return invoke();
      },
    },
    PROJECT_SANDBOX: { get: invoke, idFromName: invoke },
    PROJECT_COORDINATOR: { get: invoke, idFromName: invoke },
  };
  expect(bindings).not.toHaveProperty("BROWSER");
  expect(bindings).not.toHaveProperty("BROWSER_QUOTA");
  const app = createApiApp();
  for (const headers of [
    { Cookie: "private-stale-human" },
    { Authorization: "Bearer private-stale-agent" },
    {},
  ])
    for (const action of [
      "open",
      "inspect",
      "interact",
      "screenshot",
      "close",
    ]) {
      const response = await app.request(
        `/v1/projects/prj_01k5dpy000e008000000000004/browser/${action}`,
        {
          method: action === "inspect" ? "GET" : "POST",
          headers,
        },
        bindings,
        createExecutionContext(),
      );
      expect(response.status).toBe(404);
      const body = await response.text();
      expect(JSON.parse(body)).toMatchObject({
        code: "request.not_found",
        retry: "never",
      });
      expect(body).not.toContain("private-stale");
    }
  expect(invoke).not.toHaveBeenCalled();
});
