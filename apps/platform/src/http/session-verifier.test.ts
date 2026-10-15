import { describe, expect, it, vi } from "vitest";
import { Telemetry } from "../observability.js";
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

it.each(["read", "utf8", "json", "limit_cleanup"] as const)(
  "retains actual session %s reason and never treats a dependency failure as anonymous",
  async (mode) => {
    const fetch = vi.fn(async () => {
      if (mode === "read")
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.error(new Error("distinct Auth session stream reset"));
            },
          }),
        );
      if (mode === "utf8") return new Response(new Uint8Array([255]));
      if (mode === "json") return new Response("private-body-not-json");
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(16385));
          },
          cancel() {
            throw new Error("distinct Auth session cancellation failed");
          },
        }),
      );
    });
    const records: Record<string, unknown>[] = [];
    const emit = (record: Record<string, unknown>) => {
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
    const error = await new BetterAuthSessionVerifier("https://auth.example", {
      fetch,
    })
      .verify(request({ Cookie: "session=private" }))
      .catch((error) => error);
    expect(error).toMatchObject({ code: "auth.unavailable", status: 503 });
    telemetry.capture(error);
    expect(fetch).toHaveBeenCalledOnce();
    const record = records.find((record) => record.event === "platform.error");
    expect(record).toMatchObject({ phase: "auth.session_decode" });
    const graph = JSON.stringify(record?.["exception.evidence"]);
    expect(graph).toContain(
      mode === "read"
        ? "distinct Auth session stream reset"
        : mode === "utf8"
          ? "encoded data"
          : mode === "json"
            ? "invalid JSON"
            : "session_response_too_large",
    );
    if (mode === "limit_cleanup")
      expect(graph).toContain("distinct Auth session cancellation failed");
    expect(graph).not.toMatch(/private-body-not-json|session=private/);
  },
);
