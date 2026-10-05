import { validateCimdMetadata } from "@better-auth/cimd";
import { describe, expect, it } from "vitest";
import chatgptMetadata from "./fixtures/chatgpt-client.json";
import {
  CimdTransportUnavailableError,
  failClosedCimdFetch,
  rejectUnconfiguredCimdFetch,
} from "../src/cimd.js";

describe("CIMD Metadata Transport (apps/auth)", () => {
  it("preserves ChatGPT's singular private_key_jwt preference", () => {
    // Public document observed 2026-10-04; no live network or client credentials.
    const result = validateCimdMetadata(
      chatgptMetadata.client_id,
      chatgptMetadata,
      {
        metadataProfile: "mcp-2026-07-28",
      },
    );
    expect(result.valid).toBe(true);
    expect(result.metadata?.token_endpoint_auth_method).toBe("private_key_jwt");
  });

  it("defaults to none rather than negotiating a plural-only method list", () => {
    const { token_endpoint_auth_method: _singular, ...metadata } =
      chatgptMetadata;
    const result = validateCimdMetadata(
      metadata.client_id,
      {
        ...metadata,
        token_endpoint_auth_methods_supported: ["private_key_jwt"],
      },
      { metadataProfile: "mcp-2026-07-28" },
    );
    expect(result.valid).toBe(true);
    expect(result.metadata?.token_endpoint_auth_method).toBe("none");
  });

  it("exports failClosedCimdFetch and backwards-compatible rejectUnconfiguredCimdFetch", () => {
    expect(failClosedCimdFetch).toBeDefined();
    expect(rejectUnconfiguredCimdFetch).toBe(failClosedCimdFetch);
  });

  it("failClosedCimdFetch throws CimdTransportUnavailableError explaining missing runtime primitives", async () => {
    await expect(
      failClosedCimdFetch("https://client.example.com/oauth/client.json"),
    ).rejects.toThrow(CimdTransportUnavailableError);

    await expect(
      failClosedCimdFetch("https://client.example.com/oauth/client.json"),
    ).rejects.toThrow(
      "CIMD metadata transport is disabled: Cloudflare Worker runtime cannot satisfy DNS-pinning and TLS-verification invariants",
    );
  });

  it("fails closed without network activity regardless of URL or request options", async () => {
    const controller = new AbortController();
    await expect(
      failClosedCimdFetch("https://attacker.invalid/metadata.json", {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }),
    ).rejects.toThrow(CimdTransportUnavailableError);

    await expect(
      failClosedCimdFetch(new URL("https://127.0.0.1/metadata.json")),
    ).rejects.toThrow(CimdTransportUnavailableError);
  });
});
