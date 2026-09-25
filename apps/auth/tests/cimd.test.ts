import { describe, expect, it } from "vitest";
import {
  CimdTransportUnavailableError,
  failClosedCimdFetch,
  rejectUnconfiguredCimdFetch,
} from "../src/cimd.js";

describe("CIMD Metadata Transport (apps/auth)", () => {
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
