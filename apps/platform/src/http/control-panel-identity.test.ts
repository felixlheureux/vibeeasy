import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import { createControlPanelIdentity } from "./control-panel-identity.js";

describe("control-panel identity", () => {
  it("derives identity through the Auth Worker on each request", async () => {
    const authFetch = vi.fn(async (request: Request) => {
      expect(new URL(request.url).pathname).toBe("/api/auth/get-session");
      return Response.json(
        request.headers.get("Cookie") === "valid"
          ? { user: { id: "usr_123" } }
          : null,
      );
    });
    const env = {
      AUTH: { fetch: authFetch },
      BETTER_AUTH_URL: "https://auth-dev.vibeeasy.dev",
    };
    const app = createControlPanelIdentity();
    app.onError(
      (error) =>
        new Response(null, {
          status: error instanceof VibeEasyError ? error.status : 500,
        }),
    );
    const anonymous = await app.request("/identity", {}, env);
    expect(anonymous.status).toBe(401);
    const authorized = await app.request(
      "/identity",
      { headers: { Cookie: "valid" } },
      env,
    );
    expect(authorized.status).toBe(200);
    const identity = (await authorized.json()) as {
      authenticated: boolean;
      accountScope: string;
    };
    expect(identity.authenticated).toBe(true);
    expect(identity.accountScope).toMatch(/^[0-9a-f]{64}$/);
    expect(identity.accountScope).not.toContain("usr_123");
    expect(authorized.headers.get("Cache-Control")).toBe("no-store");
    const expired = await app.request(
      "/identity",
      { headers: { Cookie: "expired" } },
      env,
    );
    expect(expired.status).toBe(401);
    expect(authFetch).toHaveBeenCalledTimes(2);
  });
});
