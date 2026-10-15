import * as dbModule from "@vibeeasy/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthApp } from "../src/index.js";

describe("Database client request lifecycle (auth)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const dummyEnv = {
    HYPERDRIVE: {
      connectionString: "postgres://fake:fake@127.0.0.1:5432/fake",
    },
    BETTER_AUTH_URL: "http://localhost:8788",
    BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
    MCP_RESOURCE_URL: "http://localhost:8787/mcp",
    VIBEEASY_ENVIRONMENT: "test",
    VIBEEASY_RELEASE: "test",
  } as never;

  function mockScope(db: unknown, close: () => Promise<void>) {
    vi.spyOn(dbModule, "withConnectedDatabase").mockImplementation(async (_input, action, report) => {
      let result: unknown;
      let primary: unknown;
      let failed = false;
      try { result = await action(db as never); }
      catch (error) { primary = error; failed = true; }
      try { await close(); }
      catch (error) {
        if (failed) throw new AggregateError([primary, error], "Database action and connection cleanup failed", { cause: primary });
        report(error);
        return result as never;
      }
      if (failed) throw primary;
      return result as never;
    });
  }

  it("3. auth handler closes/releases handle on request completion", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });

    mockScope(
      {
          select: vi.fn().mockReturnThis(),
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue([]),
      }, endSpy);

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

    mockScope({ execute: vi.fn(async () => ({ rows: [{ val: 1 }] })) }, endSpy);

    const app = createAuthApp();
    const res = await app.request("/ready", {}, dummyEnv);

    expect(res.status).toBe(200);
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);
  });

  it("failed connection denies readiness without a success response", async () => {
    vi.spyOn(dbModule, "withConnectedDatabase").mockImplementation(async () => {
      throw new Error("connection refused password=private-connect-password");
    });
    const response = await createAuthApp().request("/ready", {}, dummyEnv);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private-connect-password");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each(["action", "cleanup", "both"] as const)(
    "readiness %s captures the actual dependency/close reasons with truthful status",
    async (mode) => {
      const close = vi.fn(async () => {
        if (mode !== "action")
          throw new Error(
            "distinct readiness close rejected password=private-close-password",
          );
      });
      mockScope(
        { execute: async () => {
                if (mode !== "cleanup")
                  throw new Error(
                    "distinct readiness database disconnected password=private-db-password",
                  );
              } }, close);
      const pending: Promise<unknown>[] = [],
        events: string[] = [];
      const fetch = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (_url, init) => {
          events.push(String(init?.body ?? ""));
          return new Response("", { status: 200 });
        });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const response = await createAuthApp().request(
          "/ready",
          {},
          {
            ...(dummyEnv as object),
            SENTRY_AUTH_DSN:
              "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
          },
          {
            props: {},
            waitUntil: (work) => {
              pending.push(work);
            },
            passThroughOnException: () => {},
          },
        );
        expect(response.status).toBe(mode === "cleanup" ? 200 : 503);
        expect(close).toHaveBeenCalledOnce();
        expect(await response.text()).not.toMatch(/disconnected|password/);
        await Promise.all(pending);
        expect(events).toHaveLength(1);
        if (mode !== "cleanup")
          expect(events[0]).toContain(
            "distinct readiness database disconnected",
          );
        if (mode !== "action")
          expect(events[0]).toContain("distinct readiness close rejected");
        expect(events[0]).toContain(
          mode === "cleanup" ? "database_cleanup" : "auth.readiness",
        );
        expect(events[0]).not.toMatch(
          /private-db-password|private-close-password/,
        );
      } finally {
        await Promise.all(pending);
        fetch.mockRestore();
        log.mockRestore();
      }
    },
  );

  it("auth ready endpoint redacts database errors without leaking internal message", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });
    const sensitiveError =
      "FATAL: password authentication failed for user postgres_secret";

    mockScope(
      { execute: vi.fn(async () => {
          throw new Error(sensitiveError);
        }) }, endSpy);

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
