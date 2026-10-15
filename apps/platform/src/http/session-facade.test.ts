import {
  ControlPanelSignInSchema,
  MAX_SIGN_IN_REQUEST_BYTES,
  SessionSignInSchema,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { Telemetry } from "../observability.js";
import { createSessionFacade } from "./session-facade.js";

describe("session facade unit logic", () => {
  it("rejects preview-origin mutations before reaching Auth", async () => {
    const fetch = vi.fn();
    const app = createSessionFacade();
    const response = await app.request(
      "/sign-out",
      {
        method: "POST",
        headers: {
          Origin: "https://p-example.vibeeasy.dev",
          "Sec-Fetch-Site": "same-site",
        },
      },
      { AUTH: { fetch } },
    );
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("forwards sign-in request and propagates Set-Cookie to caller", async () => {
    const mockAuthFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie":
            "better-auth.session_token=test-token; Path=/; HttpOnly; SameSite=Lax",
        },
      }),
    );

    const app = createSessionFacade();
    const env = {
      BETTER_AUTH_URL: "https://auth.vibeeasy.dev",
      AUTH: { fetch: mockAuthFetch },
    };

    const res = await app.request(
      "/sign-in",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "user@example.com",
          password: "password123",
        }),
      },
      env,
    );

    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toContain(
      "better-auth.session_token=test-token",
    );
    expect(mockAuthFetch).toHaveBeenCalledTimes(1);
    const firstCall = mockAuthFetch.mock.calls[0];
    expect(firstCall).toBeDefined();
    if (!firstCall) throw new Error("Expected auth call");
    const calledUrl = new URL((firstCall[0] as Request).url);
    expect(calledUrl.pathname).toBe("/api/auth/sign-in/email");
    expect((firstCall[0] as Request).headers.get("Origin")).toBe(
      "https://auth.vibeeasy.dev",
    );
    expect(await (firstCall[0] as Request).json()).toEqual({
      email: "user@example.com",
      password: "password123",
    });
  });

  it.each(["sign-up", "sign-in"])(
    "forwards invitation only on %s signup",
    async (operation) => {
      const token = "vbe_beta_test-invitation";
      const fetch = vi.fn(async (request: Request) => {
        const body = (await request.json()) as Record<string, unknown>;
        expect(body.invite_token).toBe(
          operation === "sign-up" ? token : undefined,
        );
        expect(new URL(request.url).search).toBe("");
        return Response.json({ error: token }, { status: 403 });
      });
      const response = await createSessionFacade().request(
        `/${operation}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "friend@example.com",
            password: "ValidPassword123!",
            invite_token: token,
          }),
        },
        { AUTH: { fetch } },
      );
      expect(response.status).toBe(401);
      expect(await response.text()).not.toContain(token);
      expect(fetch).toHaveBeenCalledOnce();
    },
  );

  it("rejects malformed or invalid direct sign-in requests before Auth", async () => {
    const fetch = vi.fn();
    const app = createSessionFacade();
    const valid = { email: "user@example.com", password: " pass word " };
    const cases: Array<{ body: string; contentType?: string }> = [
      { body: "{" },
      { body: JSON.stringify({ ...valid, email: "not-an-email" }) },
      { body: JSON.stringify({ ...valid, password: "" }) },
      { body: JSON.stringify({ ...valid, password: 1 }) },
      { body: JSON.stringify({ password: valid.password }) },
      { body: JSON.stringify({ ...valid, rememberMe: "false" }) },
      { body: JSON.stringify(valid), contentType: "text/plain" },
      {
        body: JSON.stringify({
          ...valid,
          padding: "x".repeat(MAX_SIGN_IN_REQUEST_BYTES),
        }),
      },
    ];
    for (const { body, contentType = "application/json" } of cases) {
      const response = await app.request(
        "/sign-in",
        { method: "POST", headers: { "Content-Type": contentType }, body },
        { AUTH: { fetch } },
      );
      expect(response.status).toBe(400);
      expect(await response.text()).not.toContain(valid.password);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("preserves facade options and credential bytes while omitting unsupported fields", async () => {
    const fetch = vi.fn(
      async (_request: Request) =>
        new Response("bad credentials", { status: 401 }),
    );
    const app = createSessionFacade();
    const body = {
      email: "user@example.com",
      password: " pass word ",
      rememberMe: false,
      callbackURL: "/after-sign-in",
      ignored: "value",
    };
    expect(SessionSignInSchema.safeParse(body).success).toBe(true);
    expect(ControlPanelSignInSchema.safeParse(body).success).toBe(true);
    const response = await app.request(
      "/sign-in",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      { AUTH: { fetch } },
    );
    expect(response.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
    const forwarded = fetch.mock.calls[0]?.[0];
    expect(forwarded).toBeDefined();
    if (!forwarded) throw new Error("Expected Auth request");
    expect(await forwarded.json()).toEqual({
      email: body.email,
      password: body.password,
      rememberMe: false,
      callbackURL: body.callbackURL,
    });
  });

  it("forwards sign-out request and propagates Set-Cookie cleanup", async () => {
    const mockAuthFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie":
            "better-auth.session_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
        },
      }),
    );

    const app = createSessionFacade();
    const env = {
      BETTER_AUTH_URL: "https://auth.vibeeasy.dev",
      AUTH: { fetch: mockAuthFetch },
    };

    const res = await app.request(
      "/sign-out",
      {
        method: "POST",
        headers: {
          Cookie: "better-auth.session_token=test-token",
          "Content-Type": "application/json",
        },
        body: "{}",
      },
      env,
    );

    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toContain("Expires=Thu, 01 Jan 1970");
    const firstCall = mockAuthFetch.mock.calls[0];
    expect(firstCall).toBeDefined();
    if (!firstCall) throw new Error("Expected auth call");
    const calledUrl = new URL((firstCall[0] as Request).url);
    expect(calledUrl.pathname).toBe("/api/auth/sign-out");
  });

  it("forwards /current to get-session", async () => {
    const mockAuthFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "user_123", email: "user@example.com" },
          session: { id: "sess_123" },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const app = createSessionFacade();
    const env = {
      BETTER_AUTH_URL: "https://auth.vibeeasy.dev",
      AUTH: { fetch: mockAuthFetch },
    };

    const res = await app.request(
      "/current",
      {
        headers: {
          Cookie: "better-auth.session_token=test-token",
        },
      },
      env,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: { id: string } };
    expect(body.user.id).toBe("user_123");
    const firstCallCurrent = mockAuthFetch.mock.calls[0];
    expect(firstCallCurrent).toBeDefined();
    if (!firstCallCurrent) throw new Error("Expected auth call");
    const calledUrl = new URL((firstCallCurrent[0] as Request).url);
    expect(calledUrl.pathname).toBe("/api/auth/get-session");
  });
});

describe("account security facade", () => {
  const body = { current_password: " old bytes ", new_password: " new bytes " };
  const origin = "http://localhost";
  const request = (
    _operation: string,
    input: unknown = body,
    extra: Record<string, string> = {},
  ) => ({
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      Cookie: "session=private",
      ...extra,
    },
    body: JSON.stringify(input),
  });
  it("translates exact password bytes and mandatory revocation, discarding Auth body/headers", async () => {
    const fetch = vi.fn(async (_req: Request) =>
      Response.json(
        { token: "never-public", user: { email: "private" } },
        {
          headers: {
            "Set-Cookie": "session=rotated; Path=/; HttpOnly",
            "X-Provider": "private",
          },
        },
      ),
    );
    const response = await createSessionFacade().request(
      "/change-password",
      request("change-password", body, {
        Authorization: "Bearer ignored",
        "X-Actor": "ignored",
      }),
      { AUTH: { fetch } },
    );
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("Set-Cookie")).toContain("rotated");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const upstream = fetch.mock.calls[0]?.[0];
    expect(upstream?.url).toBe(
      "http://localhost:8788/api/auth/change-password",
    );
    expect(upstream?.headers.get("Cookie")).toBe("session=private");
    expect(upstream?.headers.get("Authorization")).toBeNull();
    expect(upstream?.headers.get("X-Actor")).toBeNull();
    expect(await upstream?.json()).toEqual({
      currentPassword: body.current_password,
      newPassword: body.new_password,
      revokeOtherSessions: true,
    });
  });
  it("accepts cookie-free other-session revocation without exposing session tokens", async () => {
    const fetch = vi.fn(async (_req: Request) =>
      Response.json({ status: true }),
    );
    const response = await createSessionFacade().request(
      "/revoke-other-sessions",
      request("revoke-other-sessions", {}),
      { AUTH: { fetch } },
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(fetch.mock.calls[0]?.[0].url).toContain(
      "/api/auth/revoke-other-sessions",
    );
    expect(await fetch.mock.calls[0]?.[0].json()).toEqual({});
  });
  it("rejects missing/foreign Origin, same-site preview, missing session and invalid framing before Auth", async () => {
    const fetch = vi.fn();
    for (const operation of ["change-password", "revoke-other-sessions"]) {
      const input = operation === "change-password" ? body : {};
      for (const [headers, status] of [
        [{ Origin: "" }, 403],
        [{ Origin: "https://preview.vibeeasy.dev" }, 403],
        [{ "Sec-Fetch-Site": "same-site" }, 403],
        [{ Cookie: "" }, 401],
        [{ "Content-Type": "text/plain" }, 400],
      ] as const) {
        const response = await createSessionFacade().request(
          `/${operation}`,
          request(operation, input, headers),
          { AUTH: { fetch } },
        );
        expect(response.status).toBe(status);
      }
      const invalid = await createSessionFacade().request(
        `/${operation}`,
        request(operation, { ...input, token: "private" }),
        { AUTH: { fetch } },
      );
      expect(invalid.status).toBe(400);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps invalid current password safe and fails closed on invalid sessions", async () => {
    for (const [status, expected] of [
      [400, 400],
      [401, 401],
      [403, 401],
    ] as const) {
      const fetch = vi.fn(
        async () => new Response("secret password/provider body", { status }),
      );
      const response = await createSessionFacade().request(
        "/change-password",
        request("change-password"),
        { AUTH: { fetch } },
      );
      expect(response.status).toBe(expected);
      expect(await response.text()).not.toContain("secret");
    }
  });
  it.each(["transport", "cleanup", "status_cleanup"] as const)(
    "retains security %s evidence in the actual terminal sink without resubmit or credentials",
    async (mode) => {
      const records: object[] = [];
      const emit = (record: object) => {
        records.push(record);
      };
      const telemetry = new Telemetry(
        {
          service: "platform",
          environment: "test",
          release: "460-fixture",
          trace_id: crypto.randomUUID(),
        },
        {},
        { log: emit, warn: emit, error: emit },
      );
      const fetch = vi.fn(async () => {
        if (mode === "transport")
          throw new Error(
            `distinct credential transport failed ${body.current_password}`,
            { cause: new Error("underlying binding disconnected") },
          );
        return new Response(
          new ReadableStream({
            cancel() {
              throw new Error(
                `distinct response cleanup failed ${body.new_password}`,
              );
            },
          }),
          { status: mode === "status_cleanup" ? 503 : 200 },
        );
      });
      const app = createSessionFacade();
      app.onError((error) => {
        telemetry.capture(error);
        expect(error).toMatchObject({ code: "auth.outcome_unknown" });
        return new Response(null, { status: 503 });
      });
      expect(
        (
          await app.request("/change-password", request("change-password"), {
            AUTH: { fetch },
          })
        ).status,
      ).toBe(503);
      expect(fetch).toHaveBeenCalledOnce();
      const record = records.find(
        (record) =>
          (record as Record<string, unknown>).event === "platform.error",
      ) as Record<string, unknown>;
      expect(record).toBeDefined();
      const graph = JSON.stringify(record["exception.evidence"]);
      expect(graph).toContain(
        mode === "transport"
          ? "distinct credential transport failed"
          : "distinct response cleanup failed",
      );
      if (mode === "transport")
        expect(graph).toContain("underlying binding disconnected");
      if (mode === "status_cleanup") {
        expect(graph).toContain("unconfirmed response");
        expect(graph).toContain("503");
      }
      expect(graph).not.toContain(body.current_password);
      expect(graph).not.toContain(body.new_password);
      expect(graph).not.toContain("session=private");
    },
  );
  it("makes a lost response/missing rotated cookie unknown without retaining credential-bearing causes or replay", async () => {
    for (const fetch of [
      vi.fn(async () => {
        throw new Error(body.current_password);
      }),
      vi.fn(async () => Response.json({ token: "private" })),
    ]) {
      const app = createSessionFacade();
      let captured: Error | undefined;
      app.onError((error) => {
        captured = error;
        return new Response(null, { status: 503 });
      });
      const response = await app.request(
        "/change-password",
        request("change-password"),
        { AUTH: { fetch } },
      );
      expect(response.status).toBe(503);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(captured?.cause).toBeInstanceOf(Error);
      expect(String(captured?.cause)).not.toContain(body.current_password);
      expect(captured).toMatchObject({
        code: "auth.outcome_unknown",
        definition: { retry: "inspect_first" },
      });
    }
  });
});
