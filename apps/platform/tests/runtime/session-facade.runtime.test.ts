import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const fetchWorker = (url: string, init?: RequestInit) =>
  exports.default.fetch(new Request(url, init));

describe("session facade and auth boundary runtime", () => {
  it("platform rejects OAuth and /api/auth endpoints with 404", async () => {
    const authRes = await fetchWorker(
      "https://api.vibeeasy.dev/api/auth/get-session",
    );
    expect(authRes.status).toBe(404);

    const jwksRes = await fetchWorker(
      "https://api.vibeeasy.dev/.well-known/jwks.json",
    );
    expect(jwksRes.status).toBe(404);

    const tokenRes = await fetchWorker(
      "https://api.vibeeasy.dev/api/auth/token",
    );
    expect(tokenRes.status).toBe(404);
  });

  it("serves session routes on the API origin", async () => {
    const res = await fetchWorker("https://api.vibeeasy.dev/session/current");
    // Since mock AUTH is configured in vitest.runtime.config.ts, it calls AUTH
    expect([200, 401]).toContain(res.status);
  });
});
