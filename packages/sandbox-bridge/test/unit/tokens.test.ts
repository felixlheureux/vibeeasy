import { describe, it, expect } from "vitest";
import { createWorkspaceToken, verifyAndExtractWorkspaceId } from "../../src/platform/tokens.js";

describe("self-routing expiring workspace tokens", () => {
  const secret = "super-secret-bridge-signing-key-1234";
  const workspaceId = "ws_0191ebc6_445a_7981_9fbf_123456789abc";

  it("generates a token and successfully recovers the workspace ID", async () => {
    const token = await createWorkspaceToken(workspaceId, secret);
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(5);
    expect(token.startsWith("v1.")).toBe(true);

    const recovered = await verifyAndExtractWorkspaceId(token, secret);
    expect(recovered).toBe(workspaceId);
  });

  it("generates distinct tokens with unique nonces for the same workspace ID", async () => {
    const token1 = await createWorkspaceToken(workspaceId, secret);
    const token2 = await createWorkspaceToken(workspaceId, secret);
    expect(token1).not.toBe(token2);

    const rec1 = await verifyAndExtractWorkspaceId(token1, secret);
    const rec2 = await verifyAndExtractWorkspaceId(token2, secret);
    expect(rec1).toBe(workspaceId);
    expect(rec2).toBe(workspaceId);
  });

  it("rejects token if signature does not match secret", async () => {
    const token = await createWorkspaceToken(workspaceId, secret);
    const recovered = await verifyAndExtractWorkspaceId(token, "wrong-secret");
    expect(recovered).toBeNull();
  });

  it("rejects expired tokens", async () => {
    // Generate token with negative TTL (already expired)
    const token = await createWorkspaceToken(workspaceId, secret, -10);
    const recovered = await verifyAndExtractWorkspaceId(token, secret);
    expect(recovered).toBeNull();
  });

  it("rejects tampered workspace ID payload", async () => {
    const token = await createWorkspaceToken(workspaceId, secret);
    const parts = token.split(".");
    const tamperedParts = [parts[0], "dGFtcGVyZWQ", parts[2], parts[3], parts[4]];
    const tamperedToken = tamperedParts.join(".");

    const recovered = await verifyAndExtractWorkspaceId(tamperedToken, secret);
    expect(recovered).toBeNull();
  });

  it("rejects malformed token strings", async () => {
    expect(await verifyAndExtractWorkspaceId("", secret)).toBeNull();
    expect(await verifyAndExtractWorkspaceId("not-a-token", secret)).toBeNull();
    expect(await verifyAndExtractWorkspaceId("part1.part2", secret)).toBeNull();
    expect(await verifyAndExtractWorkspaceId("a.b.c.d", secret)).toBeNull();
    expect(await verifyAndExtractWorkspaceId("v2.a.b.c.d", secret)).toBeNull();
  });
});
