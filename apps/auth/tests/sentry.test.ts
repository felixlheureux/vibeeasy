import type { CloudflareOptions } from "@sentry/cloudflare";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import { createAuthApp } from "../src/index.js";
import { authDefectCapture } from "../src/sentry.js";

describe("Auth Sentry boundary", () => {
  it("captures one unexpected Hono failure while expected auth responses remain quiet", async () => {
    const pending: Promise<unknown>[] = [];
    const requests: string[] = [];
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, options) => {
        requests.push(String(options?.body ?? ""));
        return new Response("", { status: 200 });
      });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = createAuthApp();
      app.get("/unexpected-test", () => {
        throw new Error("private-password customer-source");
      });
      app.get("/expected-test", () => {
        throw new HTTPException(400, { message: "Invalid input" });
      });
      const env = {
        SENTRY_AUTH_DSN:
          "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
        VIBEEASY_RELEASE: "a".repeat(40),
        VIBEEASY_ENVIRONMENT: "test",
      };
      const ctx = {
        props: {},
        waitUntil: (work: Promise<unknown>) => {
          pending.push(work);
        },
        passThroughOnException: () => {},
      };
      expect(
        (await app.request("/expected-test", undefined, env, ctx)).status,
      ).toBe(400);
      expect(requests).toHaveLength(0);
      expect(
        (
          await app.request(
            "/unexpected-test",
            {
              headers: {
                Cookie: "private-cookie",
                Authorization: "Bearer private-token",
              },
            },
            env,
            ctx,
          )
        ).status,
      ).toBe(500);
      await Promise.all(pending);
      expect(requests).toHaveLength(1);
      expect(requests[0]).not.toMatch(
        /private-password|customer-source|private-cookie|private-token/,
      );
      expect(log).toHaveBeenCalledOnce();
      fetch.mockRejectedValueOnce(new Error("Sentry unavailable"));
      const failedTransport = await app.request(
        "/unexpected-test",
        undefined,
        env,
        ctx,
      );
      expect(failedTransport.status).toBe(500);
      expect(await failedTransport.text()).toBe("Internal Server Error");
      await Promise.all(pending);
    } finally {
      fetch.mockRestore();
      log.mockRestore();
    }
  });
  it("uses the Auth project and excludes exception credentials, bodies and source", async () => {
    const pending: Promise<unknown>[] = [];
    const envelopes: unknown[] = [];
    const transport: CloudflareOptions["transport"] = () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return { statusCode: 200 };
      },
      flush: async () => true,
    });
    const error = new Error(
      "cookie=private-cookie OAuth-code password private-source",
    );
    error.stack = "Error: private-cookie\n at authHandler (entrypoint.js:2:3)";
    authDefectCapture(
      {
        SENTRY_AUTH_DSN:
          "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
        VIBEEASY_RELEASE: "a".repeat(40),
        VIBEEASY_ENVIRONMENT: "development",
      },
      {
        waitUntil: (work) => {
          pending.push(work);
        },
      },
      transport,
    )(error, { error_code: "internal.unexpected" });
    await Promise.all(pending);
    expect(envelopes).toHaveLength(1);
    const value = JSON.stringify(envelopes);
    expect(value).toContain('"service":"auth"');
    expect(value).toContain('"filename":"entrypoint.js"');
    expect(value).not.toMatch(
      /private-cookie|OAuth-code|password|private-source/,
    );
  });
  it("preserves Hono unexpected/expected HTTP behavior with Sentry disabled locally", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = createAuthApp();
      app.get("/defect-fixture", () => {
        throw new Error("defect");
      });
      app.get("/expected-fixture", () => {
        throw new HTTPException(401, { message: "Unauthorized" });
      });
      const defect = await app.request("/defect-fixture", undefined, {});
      expect(defect.status).toBe(500);
      expect(await defect.text()).toBe("Internal Server Error");
      const expected = await app.request("/expected-fixture", undefined, {});
      expect(expected.status).toBe(401);
      expect(await expected.text()).toBe("Unauthorized");
      expect(log).toHaveBeenCalledOnce();
    } finally {
      log.mockRestore();
    }
  });
});
