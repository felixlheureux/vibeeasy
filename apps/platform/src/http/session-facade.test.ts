import {
  ControlPanelSignInSchema,
  MAX_SIGN_IN_REQUEST_BYTES,
  SessionSignInSchema,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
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
