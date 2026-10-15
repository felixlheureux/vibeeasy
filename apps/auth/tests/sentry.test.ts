import type { CloudflareOptions, ErrorEvent } from "@sentry/cloudflare";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import { createAuthFailureCapture } from "../src/failure-capture.js";
import { createAuthApp } from "../src/index.js";
import { authDefectCapture } from "../src/sentry.js";

describe("Auth Sentry boundary", () => {
  it("still delivers the owned SDK occurrence when console fails and does not duplicate the same hook/framework error", async () => {
    const pending: Promise<unknown>[] = [],
      events: string[] = [];
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, init) => {
        events.push(String(init?.body ?? ""));
        return new Response("", { status: 200 });
      });
    const log = vi.spyOn(console, "error").mockImplementation(() => {
      throw new Error("owned console sink rejected");
    });
    try {
      const capture = createAuthFailureCapture(
        {
          SENTRY_AUTH_DSN:
            "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
          VIBEEASY_ENVIRONMENT: "test",
        },
        {
          waitUntil: (work) => {
            pending.push(work);
          },
        },
      );
      const error = new Error(
        "distinct admission infrastructure unavailable opaque-private-invite",
      );
      capture(error, { phase: "admission.validation" }, [
        "opaque-private-invite",
      ]);
      capture(error, { phase: "auth.api" });
      await Promise.all(pending);
      expect(events).toHaveLength(1);
      expect(log).toHaveBeenCalledOnce();
      expect(events[0]).toContain(
        "distinct admission infrastructure unavailable",
      );
      expect(events[0]).not.toContain("opaque-private-invite");
    } finally {
      await Promise.all(pending);
      fetch.mockRestore();
      log.mockRestore();
    }
  });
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
        throw new Error(
          "Identity store connection refused password=private-password",
        );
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
      expect(requests[0]).toContain("Identity store connection refused");
      expect(log.mock.calls[0]?.[0]).toHaveProperty(
        "message",
        "Identity store connection refused password=[REDACTED]",
      );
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
      "OAuth key lookup failed cookie=private-cookie password=private-password",
    );
    error.stack =
      "Error: cookie=private-cookie\n at authHandler (entrypoint.js:2:3)";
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
    expect(value).toContain("OAuth key lookup failed");
    expect(value).toContain("authHandler");
    expect(value).toContain('"service":"auth"');
    expect(value).toContain('"filename":"entrypoint.js"');
    expect(value).not.toMatch(/private-cookie|private-password/);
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

describe("444 actual SDK exception graph — auth", () => {
  function sdk(transportFailure?: "send" | "flush" | "factory") {
    const envelopes: unknown[] = [];
    const pending: Promise<unknown>[] = [];
    const fallback = vi.fn();
    const capture = authDefectCapture(
      {
        SENTRY_AUTH_DSN: "https://key@o1.ingest.sentry.io/1",
        VIBEEASY_RELEASE: "a".repeat(40),
        VIBEEASY_ENVIRONMENT: "test",
      },
      {
        waitUntil(work) {
          pending.push(work);
        },
      },
      () => {
        if (transportFailure === "factory")
          throw new Error("SDK construction refused");
        return {
          send: async (envelope) => {
            envelopes.push(envelope);
            if (transportFailure === "send")
              throw new Error("Delivery refused password=delivery-canary");
            return { statusCode: 200 };
          },
          flush: async () => {
            if (transportFailure === "flush") throw new Error("Flush refused");
            return true;
          },
        };
      },
      fallback,
    );
    return {
      capture,
      fallback,
      settle: async () => {
        await Promise.all(pending);
      },
      events: () =>
        envelopes.map(
          (envelope) =>
            (
              (envelope as unknown[])[1] as [{ type: string }, ErrorEvent][]
            ).find((item) => item[0].type === "event")?.[1],
        ),
    };
  }
  function error(message: string, cause?: Error) {
    const value = new Error(message, cause ? { cause } : undefined);
    value.name = "ProviderConnectionError";
    value.stack = `ProviderConnectionError: ${message}\n at recover (entrypoint.js:12:4)\n at customer (/workspace/project/customer.js:1:2)`;
    return value;
  }
  it("444-A/E retains distinct reasons and repeated-type cause order without occurrence fingerprints", async () => {
    const f = sdk();
    for (const reason of [
      "Archive checksum mismatch",
      "Database connection refused",
      "Archive checksum mismatch",
    ])
      f.capture(
        error(
          "Restore failed",
          error("Provider request failed", error(reason)),
        ),
        {
          error_id: crypto.randomUUID(),
          origin_error_id: "origin-1",
          phase: "source.restore",
        },
      );
    await f.settle();
    const events = f.events();
    expect(events).toHaveLength(3);
    expect(events[0]?.exception?.values?.map((node) => node.value)).toEqual([
      "Archive checksum mismatch",
      "Provider request failed",
      "Restore failed",
    ]);
    expect(events[1]?.exception?.values?.[0]?.value).toBe(
      "Database connection refused",
    );
    expect(events[2]?.exception).toEqual(events[0]?.exception);
    expect(events[0]?.tags?.error_id).not.toBe(events[2]?.tags?.error_id);
    expect(events[0]?.tags).toMatchObject({
      phase: "source.restore",
      origin_error_id: "origin-1",
    });
    for (const event of events) {
      expect(event?.sdk?.settings?.infer_ip).toBe("never");
      expect(event?.user).toEqual({ geo: {} });
      expect(event?.fingerprint).toBeUndefined();
      expect(
        event?.exception?.values?.every(
          (node) => node.type === "ProviderConnectionError",
        ),
      ).toBe(true);
      expect(event?.exception?.values?.[0]?.mechanism).toMatchObject({
        source: "cause",
        parent_id: 1,
        exception_id: 2,
      });
      expect(
        event?.exception?.values?.at(-1)?.stacktrace?.frames?.[0],
      ).toMatchObject({
        filename: "entrypoint.js",
        function: "recover",
        lineno: 12,
        colno: 4,
      });
    }
  });
  it("444-B retains all bounded aggregate children and labels omitted evidence with valid parent identities", async () => {
    const f = sdk();
    f.capture(
      new AggregateError(
        [error("Cleanup refused"), error("Observation refused")],
        "Settlement failed",
        { cause: error("Original native refusal") },
      ),
      {},
    );
    f.capture(
      new AggregateError(
        Array.from({ length: 20 }, (_, index) => error(`Failure ${index}`)),
        "Many failures",
      ),
      {},
    );
    await f.settle();
    const first = f.events()[0];
    expect(first?.exception?.values?.map((node) => node.value)).toEqual([
      "Observation refused",
      "Cleanup refused",
      "Original native refusal",
      "Settlement failed",
    ]);
    const root = first?.exception?.values?.at(-1);
    expect(root?.mechanism).toMatchObject({
      is_exception_group: true,
      exception_id: 0,
    });
    for (const child of first?.exception?.values?.slice(0, -1) ?? [])
      expect(child.mechanism?.parent_id).toBe(0);
    expect(
      first?.exception?.values
        ?.slice(0, 2)
        .map((node) => node.mechanism?.source),
    ).toEqual(["errors[1]", "errors[0]"]);
    const second = f.events()[1];
    expect(second?.exception?.values?.length).toBeLessThanOrEqual(32);
    expect(JSON.stringify(second)).toMatch(
      /aggregate_limit|diagnostic_graph_incomplete/,
    );
    const ids = second?.exception?.values?.map(
      (node) => node.mechanism?.exception_id,
    );
    for (const child of second?.exception?.values?.slice(0, -1) ?? [])
      expect(ids).toContain(child.mechanism?.parent_id);
  });
  it("444-F bounds and redacts every node while excluding adjacent request/payload fields", async () => {
    const f = sdk();
    const root = error(
      "Backup denied password=password-canary",
      error(
        "Signature expired https://storage.invalid/object?token=signed-canary",
      ),
    );
    Object.assign(root, {
      body: "customer-source-canary",
      headers: { authorization: "Bearer header-canary" },
      stdout: "output-canary",
    });
    f.capture(root, {
      error_id: "occurrence-1",
      body: "body-canary",
      source: "source-canary",
      SENTRY_AUTH_TOKEN: "tooling-canary",
    });
    await f.settle();
    const serialized = JSON.stringify(f.events());
    expect(serialized).toContain("Backup denied");
    expect(serialized).toContain("Signature expired");
    expect(serialized).toContain("[REDACTED]");
    expect(serialized).not.toMatch(
      /password-canary|signed-canary|header-canary|customer-source-canary|output-canary|body-canary|source-canary|tooling-canary|Unexpected .* defect/,
    );
    const huge = sdk();
    huge.capture(
      new AggregateError(
        Array.from({ length: 50 }, () =>
          error(`Diagnostic reason ${"測試".repeat(20_000)}`),
        ),
        "bounded failure",
      ),
      {},
    );
    await huge.settle();
    expect(
      new TextEncoder().encode(JSON.stringify(huge.events())).length,
    ).toBeLessThan(65_536);
  });
  it.each(["send", "flush", "factory"] as const)(
    "444-G contains %s failure in one independent fallback",
    async (failure) => {
      const f = sdk(failure);
      const original = error("Product operation refused");
      expect(() =>
        f.capture(original, { error_id: "occurrence-1" }),
      ).not.toThrow();
      await f.settle();
      expect(original.message).toBe("Product operation refused");
      expect(f.fallback).toHaveBeenCalledOnce();
      expect(f.fallback).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "telemetry.delivery_failed",
          error_id: "occurrence-1",
          sink: "sentry",
        }),
      );
      expect(f.events()).toHaveLength(failure === "factory" ? 0 : 1);
    },
  );
  it("444-G retains deferred send under the invocation lifetime and contains a rejecting fallback", async () => {
    const pending: Promise<unknown>[] = [];
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    let completed = false;
    const capture = authDefectCapture(
      { SENTRY_AUTH_DSN: "https://key@o1.ingest.sentry.io/1" },
      {
        waitUntil(work) {
          pending.push(work);
        },
      },
      () => ({
        send: async () => {
          await delivery;
          completed = true;
          throw new Error("delivery refused");
        },
        flush: async () => true,
      }),
      () => {
        throw new Error("fallback refused");
      },
    );
    capture(error("Original failure"), {});
    expect(pending).toHaveLength(1);
    expect(completed).toBe(false);
    release();
    await Promise.all(pending);
    expect(completed).toBe(true);
  });
});

it("444-H preserves the original RPC and escaping fetch failures through Auth owners", async () => {
  const { default: AuthWorker } = await import("../src/entrypoint.js");
  const oauth = await import("../src/oauth.js");
  const index = await import("../src/index.js");
  const pending: Promise<unknown>[] = [];
  const envelopes: string[] = [];
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (_input, init) => {
      envelopes.push(String(init?.body));
      return new Response("", { status: 200 });
    });
  const original = new Error("JWKS persistence refused password=rpc-canary", {
    cause: new TypeError("Token storage connection refused"),
  });
  const server = vi
    .spyOn(oauth, "createOAuthAuthorizationServer")
    .mockImplementation(() => {
      throw original;
    });
  const escaping = vi.spyOn(index.default, "fetch").mockImplementation(() => {
    throw "Escaping Auth refusal password=fetch-canary";
  });
  const owner = {
    env: { SENTRY_AUTH_DSN: "https://key@o1.ingest.sentry.io/1" },
    ctx: {
      waitUntil(work: Promise<unknown>) {
        pending.push(work);
      },
    },
  };
  try {
    await expect(
      Reflect.apply(AuthWorker.prototype.validateToken, owner, [
        "https://api.invalid",
        "caller-token-canary",
      ]),
    ).rejects.toMatchObject({
      message: "JWKS persistence refused password=[REDACTED]",
      cause: { name: "TypeError", message: "Token storage connection refused" },
      authOrigin: {
        version: 1,
        delivery: "scheduled",
        error_id: expect.any(String),
      },
    });
    await expect(
      Reflect.apply(AuthWorker.prototype.fetch, owner, [
        new Request("https://auth.invalid/"),
      ]),
    ).rejects.toBe("Escaping Auth refusal password=fetch-canary");
    await Promise.all(pending);
    expect(envelopes).toHaveLength(2);
    expect(envelopes[0]).toContain("JWKS persistence refused");
    expect(envelopes[0]).toContain("Token storage connection refused");
    expect(envelopes[1]).toContain("Escaping Auth refusal");
    expect(envelopes.join(" ")).not.toMatch(
      /rpc-canary|fetch-canary|caller-token-canary/,
    );
  } finally {
    server.mockRestore();
    escaping.mockRestore();
    request.mockRestore();
  }
});
