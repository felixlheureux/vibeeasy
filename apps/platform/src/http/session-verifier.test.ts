import { describe, expect, it, vi } from "vitest";
import { BetterAuthSessionVerifier } from "./session-verifier.js";

const request = (headers?: HeadersInit) =>
  new Request("https://api.example/v1/apps", { headers });

describe("BetterAuthSessionVerifier", () => {
  it("returns anonymous when credentials are absent or invalid", async () => {
    const fetcher = { fetch: vi.fn() };
    const verifier = new BetterAuthSessionVerifier(
      "https://auth.example",
      fetcher,
    );
    await expect(verifier.verify(request())).resolves.toEqual({
      kind: "anonymous",
    });
    fetcher.fetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(
      verifier.verify(request({ Cookie: "session=invalid" })),
    ).resolves.toEqual({ kind: "anonymous" });
  });

  it("returns the authenticated principal", async () => {
    const verifier = new BetterAuthSessionVerifier("https://auth.example", {
      fetch: vi.fn(async () => Response.json({ user: { id: "user-1" } })),
    });
    await expect(
      verifier.verify(request({ Cookie: "session=valid" })),
    ).resolves.toEqual({
      kind: "authenticated",
      principal: { userId: "user-1" },
    });
  });

  it.each([
    { fetch: vi.fn(async () => new Response(null, { status: 503 })) },
    {
      fetch: vi.fn(async () => {
        throw new Error("binding unavailable");
      }),
    },
  ])("maps auth infrastructure failure to a retryable 503", async (fetcher) => {
    const verifier = new BetterAuthSessionVerifier(
      "https://auth.example",
      fetcher,
    );
    await expect(
      verifier.verify(request({ Cookie: "session=unknown" })),
    ).rejects.toMatchObject({ code: "auth.unavailable", status: 503 });
  });
});
