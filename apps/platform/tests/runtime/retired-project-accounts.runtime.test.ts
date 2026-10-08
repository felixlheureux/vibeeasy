import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";
import { createApiApp } from "../../src/http/api.js";

it("actual Platform composition denies all retired status/create/reset routes for human, bearer and anonymous callers without provider invocation or credential reflection", async () => {
  const invoke = vi.fn(() => {
    throw new Error("Retired route contacted a capability");
  });
  const project = "prj_01k5dpy000e008000000000004";
  const bindings = {
    ...env,
    AUTH: { fetch: invoke, validateToken: invoke },
    HYPERDRIVE: {
      get connectionString() {
        return invoke();
      },
    },
    PROJECT_SANDBOX: { getByName: invoke },
    PROJECT_COORDINATOR: { getByName: invoke },
    DISPATCHER: { get: invoke },
  };
  const app = createApiApp();
  for (const headers of [
    { Cookie: "stale-human-session" },
    { Authorization: "Bearer stale-bearer" },
    {},
  ])
    for (const target of ["working", "live"])
      for (const suffix of ["", "/first-user", "/reset-password"]) {
        const response = await app.request(
          `/v1/control-panel/projects/${project}/accounts/${target}${suffix}`,
          {
            method: suffix ? "POST" : "GET",
            headers: {
              ...headers,
              Origin: "https://dash.vibeeasy.dev",
              "Content-Type": "application/json",
            },
            ...(suffix
              ? {
                  body: JSON.stringify({
                    email: "private@example.com",
                    password: "private-synthetic-password",
                    expected_version: 0,
                  }),
                }
              : {}),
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
        for (const privateValue of [
          "private@example.com",
          "private-synthetic-password",
          "stale-human-session",
          "stale-bearer",
        ])
          expect(body).not.toContain(privateValue);
        expect(response.headers.get("set-cookie")).toBeNull();
        expect(response.headers.get("location")).toBeNull();
      }
  expect(invoke).not.toHaveBeenCalled();
});
