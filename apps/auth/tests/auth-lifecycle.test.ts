import * as dbModule from "@vibeeasy/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthApp } from "../src/index.js";

describe("Database client request lifecycle (auth)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const dummyEnv = {
    HYPERDRIVE: { connectionString: "postgres://fake:fake@127.0.0.1:5432/fake" },
    BETTER_AUTH_URL: "http://localhost:8788",
    BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
    MCP_RESOURCE_URL: "http://localhost:8787/mcp",
    VIBEEASY_ENVIRONMENT: "test",
    VIBEEASY_RELEASE: "test",
  } as never;

  it("3. auth handler closes/releases handle on request completion", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: { end: endSpy },
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      } as never;
    });

    const app = createAuthApp();

    await app.request(
      "http://localhost:8788/api/auth/session",
      {
        headers: { "Content-Type": "application/json" },
      },
      dummyEnv,
    );

    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);
  });

  it("auth ready endpoint closes/releases handle", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: { end: endSpy },
        execute: vi.fn(async () => ({ rows: [{ val: 1 }] })),
      } as never;
    });

    const app = createAuthApp();
    const res = await app.request("/ready", {}, dummyEnv);

    expect(res.status).toBe(200);
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);
  });

  it("auth ready endpoint redacts database errors without leaking internal message", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });
    const sensitiveError = "FATAL: password authentication failed for user postgres_secret";

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: { end: endSpy },
        execute: vi.fn(async () => {
          throw new Error(sensitiveError);
        }),
      } as never;
    });

    const app = createAuthApp();
    const res = await app.request("/ready", {}, dummyEnv);

    expect(res.status).toBe(503);
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);

    const bodyText = await res.text();
    expect(bodyText).not.toContain(sensitiveError);
    expect(bodyText).not.toContain("postgres_secret");

    const bodyJson = JSON.parse(bodyText);
    expect(bodyJson).toEqual({
      status: "unhealthy",
      service: "auth",
      environment: "test",
      release: "test",
    });
    expect(bodyJson).not.toHaveProperty("error");
  });
});
