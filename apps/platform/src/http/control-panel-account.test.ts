import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import { createControlPanelAccount } from "./control-panel-account.js";

function fixture(response: () => Response) {
  const fetch = vi.fn(async (request: Request) => {
    expect(request.url).toBe("https://auth.example/api/auth/get-session");
    const headerNames: string[] = [];
    request.headers.forEach((_value, key) => {
      headerNames.push(key);
    });
    expect(headerNames).toEqual(["cookie"]);
    return response();
  });
  const app = createControlPanelAccount();
  app.onError(
    (error) =>
      new Response(null, {
        status: error instanceof VibeEasyError ? error.status : 500,
        headers: { "Cache-Control": "no-store" },
      }),
  );
  const env = { BETTER_AUTH_URL: "https://auth.example", AUTH: { fetch } };
  return { app, env, fetch };
}

describe("control-panel account", () => {
  it("reads a fresh authenticated session and exposes only email", async () => {
    let email = "first@example.com";
    const { app, env, fetch } = fixture(() =>
      Response.json({
        user: { id: "internal-user", email, name: "VibeEasy user" },
        session: { token: "secret" },
      }),
    );
    for (const expected of ["first@example.com", "second@example.com"]) {
      email = expected;
      const response = await app.request(
        "/account",
        { headers: { Cookie: "valid", "X-Actor": "forged" } },
        env,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ email: expected });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("rejects anonymous reads before contacting Auth", async () => {
    const { app, env, fetch } = fixture(() => Response.json(null));
    expect((await app.request("/account", {}, env)).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([null, { user: { email: "person@example.com" } }])(
    "rejects absent or invalid sessions",
    async (session) => {
      const { app, env } = fixture(() => Response.json(session));
      const response = await app.request(
        "/account",
        { headers: { Cookie: "expired" } },
        env,
      );
      expect(response.status).toBe(401);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    },
  );
  it.each([
    () => new Response(null, { status: 401 }),
    () => new Response(null, { status: 403 }),
  ])("fails closed on rejected sessions", async (result) => {
    const { app, env } = fixture(result);
    expect(
      (await app.request("/account", { headers: { Cookie: "expired" } }, env))
        .status,
    ).toBe(401);
  });
  it.each([
    () => Response.json({ user: { id: "internal-user", email: "invalid" } }),
    () =>
      new Response('{"user": "private@example.com"', {
        headers: { "Content-Type": "application/json" },
      }),
    () => new Response(null, { status: 503 }),
    () =>
      Response.json({
        user: { id: "internal-user", email: "person@example.com" },
        padding: "x".repeat(16384),
      }),
  ])("maps malformed/oversized/outage responses safely", async (result) => {
    const { app, env } = fixture(result);
    const response = await app.request(
      "/account",
      { headers: { Cookie: "valid" } },
      env,
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private@example.com");
  });
});
