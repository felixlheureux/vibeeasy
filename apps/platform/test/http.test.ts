import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../src/index.js";

describe("control-plane HTTP boundary", () => {
  it("uses the same problem adapter for an unknown API route", async () => {
    const response = await app.request("/v1/unknown");
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    expect(await response.json()).toMatchObject({
      code: "request.not_found",
      retry: "never",
    });
  });

  it("returns a matching request ID with a safe validation error", async () => {
    const response = await app.request("/v1/apps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const requestId = response.headers.get("Request-Id");
    expect(requestId).toMatch(/^req_[0-9a-z]{26}$/);
    expect(response.status).toBe(400);
    expect(response.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    const problem = (await response.json()) as { error_id: string };
    expect(problem).toMatchObject({
      code: "request.validation_failed",
      error_id: expect.any(String),
      retry: "never",
      status: 400,
    });
    expect(problem.error_id).not.toBe(requestId);
    expect(response.headers.get("Operation-Id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("preserves a caller operation ID across separate requests", async () => {
    const operationId = crypto.randomUUID();
    const responses = await Promise.all([
      app.request("/v1/unknown", { headers: { "Operation-Id": operationId } }),
      app.request("/v1/unknown", { headers: { "Operation-Id": operationId } }),
    ]);
    expect(responses[0]?.headers.get("Operation-Id")).toBe(operationId);
    expect(responses[1]?.headers.get("Operation-Id")).toBe(operationId);
    expect(responses[0]?.headers.get("Request-Id")).not.toBe(
      responses[1]?.headers.get("Request-Id"),
    );
  });
});
