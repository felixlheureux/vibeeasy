import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const fetchWorker = (url: string, init?: RequestInit) =>
  exports.default.fetch(new Request(url, init));

describe("platform Worker HTTP boundary", () => {
  it("serves health only on the API origin", async () => {
    const api = await fetchWorker("https://api.vibeeasy.dev/health");
    expect(api.status).toBe(200);
    expect(await api.json()).toEqual({ status: "ok" });
    const preview = await fetchWorker("https://sandbox.vibeeasy.dev/health");
    expect(preview.status).toBe(404);
  });

  it("returns Problem Details for an unknown API route with correlation headers", async () => {
    const operationId = crypto.randomUUID();
    const [first, second] = await Promise.all([
      fetchWorker("https://api.vibeeasy.dev/v1/unknown", {
        headers: { "Operation-Id": operationId },
      }),
      fetchWorker("https://api.vibeeasy.dev/v1/unknown", {
        headers: { "Operation-Id": operationId },
      }),
    ]);
    expect(first.status).toBe(404);
    expect(first.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    expect(await first.json()).toMatchObject({
      code: "request.not_found",
      retry: "never",
    });
    expect(first.headers.get("Request-Id")).toMatch(/^req_[0-9a-z]{26}$/);
    expect(first.headers.get("Request-Id")).not.toBe(
      second.headers.get("Request-Id"),
    );
    expect(first.headers.get("Operation-Id")).toBe(operationId);
    expect(second.headers.get("Operation-Id")).toBe(operationId);
  });

  it("rejects invalid API input with a safe error identifier", async () => {
    const response = await fetchWorker(
      "https://api.vibeeasy.dev/v1/projects?limit=0",
    );
    expect(response.status).toBe(400);
    const problem = (await response.json()) as {
      error_id: string;
      code: string;
    };
    expect(problem.code).toBe("request.validation_failed");
    expect(problem.error_id).not.toBe(response.headers.get("Request-Id"));
    expect(response.headers.get("Operation-Id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("has no general Project creation handler in the actual Worker", async () => {
    for (const headers of [
      {},
      { Authorization: "Bearer stale-machine-token" },
      { Cookie: "better-auth.session_token=stale-session" },
    ]) {
      const response = await fetchWorker(
        "https://api.vibeeasy.dev/v1/projects",
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Retired creation", template: "app" }),
        },
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({
        code: "request.not_found",
        retry: "never",
      });
    }
  });

  it("keeps platform and preview routes on their own origins", async () => {
    const paths = ["/v1/projects", "/mcp", "/api/auth/session"];
    for (const path of paths) {
      expect(
        (await fetchWorker(`https://sandbox.vibeeasy.dev${path}`)).status,
      ).toBe(404);
    }
    for (const path of ["/s/invalid/", "/@vite/client"]) {
      expect(
        (await fetchWorker(`https://api.vibeeasy.dev${path}`)).status,
      ).toBe(404);
    }
    expect(
      (await fetchWorker("https://sandbox.vibeeasy.dev/s/invalid/")).status,
    ).toBe(404);
  });

  it("routes canonical per-project preview hosts and rejects unknown or spoofed hosts fail-closed", async () => {
    // Valid project preview host routes to preview app (404 on invalid preview token)
    const validProjectHost =
      "project-01m3chn8tcf2bscd6f2687xze9.sandbox.vibeeasy.dev";
    const previewRes = await fetchWorker(
      `https://${validProjectHost}/s/invalid/`,
    );
    expect(previewRes.status).toBe(404);

    // Unknown host fails closed
    const unknownRes = await fetchWorker("https://evil.example.com/health");
    expect(unknownRes.status).toBe(404);

    // Spoofed X-Forwarded-Host cannot cross host boundaries
    const spoofedRes = await fetchWorker("https://evil.example.com/health", {
      headers: {
        "X-Forwarded-Host": "api.vibeeasy.dev",
        "X-Original-Host": "api.vibeeasy.dev",
      },
    });
    expect(spoofedRes.status).toBe(404);

    // Trailing-dot host fails closed
    const trailingDotRes = await fetchWorker(
      "https://api.vibeeasy.dev./health",
    );
    expect(trailingDotRes.status).toBe(404);

    // Malformed preview project ID fails closed
    const malformedProjectRes = await fetchWorker(
      "https://project-badpayload.sandbox.vibeeasy.dev/",
    );
    expect(malformedProjectRes.status).toBe(404);
  });
});
