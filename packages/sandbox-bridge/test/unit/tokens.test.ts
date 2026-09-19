import { describe, it, expect } from "vitest";
import { createPreviewToken, verifyAndExtractPreviewId } from "../../src/tokens.js";

describe("self-routing preview tokens", () => {
  const secret = "super-secret-bridge-signing-key-1234";
  const previewId = "prv_0191ebc6_445a_7981_9fbf_123456789abc";

  it("generates a token and successfully recovers the preview ID", async () => {
    const token = await createPreviewToken(previewId, secret);
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(3);

    const recovered = await verifyAndExtractPreviewId(token, secret);
    expect(recovered).toBe(previewId);
  });

  it("generates distinct tokens with unique nonces for the same preview ID", async () => {
    const token1 = await createPreviewToken(previewId, secret);
    const token2 = await createPreviewToken(previewId, secret);
    expect(token1).not.toBe(token2);

    const rec1 = await verifyAndExtractPreviewId(token1, secret);
    const rec2 = await verifyAndExtractPreviewId(token2, secret);
    expect(rec1).toBe(previewId);
    expect(rec2).toBe(previewId);
  });

  it("rejects token if signature does not match secret", async () => {
    const token = await createPreviewToken(previewId, secret);
    const recovered = await verifyAndExtractPreviewId(token, "wrong-secret");
    expect(recovered).toBeNull();
  });

  it("rejects tampered preview ID payload", async () => {
    const token = await createPreviewToken(previewId, secret);
    const parts = token.split(".");
    // Tamper with the preview ID part
    const tamperedParts = ["dGFtcGVyZWQ", parts[1], parts[2]];
    const tamperedToken = tamperedParts.join(".");

    const recovered = await verifyAndExtractPreviewId(tamperedToken, secret);
    expect(recovered).toBeNull();
  });

  it("rejects malformed token strings", async () => {
    expect(await verifyAndExtractPreviewId("", secret)).toBeNull();
    expect(await verifyAndExtractPreviewId("not-a-token", secret)).toBeNull();
    expect(await verifyAndExtractPreviewId("part1.part2", secret)).toBeNull();
    expect(await verifyAndExtractPreviewId("a.b.c.d", secret)).toBeNull();
  });
});
