import { describe, expect, it, vi } from "vitest";
import {
  checkPreflight,
  verifyReadyEndpoint,
} from "../../../tests/cloud/preflight.js";
import { PostgresFixture } from "../../../tests/cloud/providers/postgres.js";

describe("cloud acceptance preflight and safety", () => {
  it("validates successful /ready endpoint response", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "ready",
        service: "auth",
        environment: "test",
        release: "abcdef1234567890abcdef1234567890abcdef12",
        contract_version: 1,
      }),
    } as unknown as Response);

    const result = await verifyReadyEndpoint(
      "https://auth.example.invalid",
      "auth",
      1,
      mockFetch as unknown as typeof fetch,
    );

    expect(result.status).toBe("ready");
    expect(result.service).toBe("auth");
    expect(result.contract_version).toBe(1);
  });

  it("fails when /ready endpoint reports non-ready status or error code", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ status: "unhealthy", service: "platform" }),
    } as unknown as Response);

    await expect(
      verifyReadyEndpoint(
        "https://api.example.invalid",
        "platform",
        1,
        mockFetch as unknown as typeof fetch,
      ),
    ).rejects.toThrow("PREFLIGHT: platform /ready returned HTTP status 503");
  });

  it("fails when service name mismatches", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "ready",
        service: "wrong-service",
        environment: "test",
        release: "123",
        contract_version: 1,
      }),
    } as unknown as Response);

    await expect(
      verifyReadyEndpoint(
        "https://api.example.invalid",
        "platform",
        1,
        mockFetch as unknown as typeof fetch,
      ),
    ).rejects.toThrow(
      'PREFLIGHT: Expected service "platform", received "wrong-service"',
    );
  });

  it("fails when contract version mismatches", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "ready",
        service: "platform",
        environment: "test",
        release: "123",
        contract_version: 2,
      }),
    } as unknown as Response);

    await expect(
      verifyReadyEndpoint(
        "https://api.example.invalid",
        "platform",
        1,
        mockFetch as unknown as typeof fetch,
      ),
    ).rejects.toThrow("contract version mismatch");
  });

  it("fails checkPreflight when auth and platform environments mismatch", async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      const isAuth = url.includes("auth");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: "ready",
          service: isAuth ? "auth" : "platform",
          environment: isAuth ? "development" : "test",
          release: "123",
          contract_version: 1,
        }),
      } as unknown as Response;
    });

    const mockConfig = {
      environment: "test",
      destructiveTestsAllowed: true as const,
      contractVersion: 1,
      target: {
        environment: "test",
        destructiveTestsAllowed: true as const,
        contractVersion: 1,
        authUrl: "https://auth.example.invalid",
        platformUrl: "https://api.example.invalid",
      },
      authUrl: "https://auth.example.invalid",
      platformUrl: "https://api.example.invalid",
      databaseUrl: "postgresql://localhost/test",
      cloudflare: {
        accountId: "123",
        apiToken: "secret",
        containerApplicationId: "12345678-1234-1234-1234-123456789012",
        platformServiceName: "api",
        destructiveTestsAllowed: true as const,
      },
      github: {
        appId: "123",
        installationId: "456",
        organization: "vibeeasy",
        privateKey: "key",
        destructiveTestsAllowed: true as const,
      },
    };

    await expect(
      checkPreflight(mockConfig, mockFetch as unknown as typeof fetch),
    ).rejects.toThrow("Environment mismatch between auth");
  });

  it("fails-closed on destructive Postgres cleanup when destructiveTestsAllowed is false", async () => {
    const fixture = new PostgresFixture({
      databaseUrl: "postgresql://localhost:5432/fake",
      destructiveTestsAllowed: false,
    });

    await expect(fixture.cleanup({ appId: "app-123" })).rejects.toThrow(
      "SAFETY: Destructive Postgres action attempted when destructiveTestsAllowed is not true",
    );
  });
});
