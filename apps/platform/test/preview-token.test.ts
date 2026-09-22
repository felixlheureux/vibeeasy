import { describe, expect, it } from "vitest";
import {
  createWorkspaceToken,
  verifyAndExtractWorkspaceId,
} from "../src/ide/preview-token.js";

describe("signed Sandbox preview tokens", () => {
  it("accepts the signed app ID and refuses tampering, another secret, and expiry", async () => {
    const secret = "preview-secret-at-least-thirty-two-bytes";
    const token = await createWorkspaceToken("app-uuid", secret, 60);
    const parts = token.split(".");
    const signature = parts[4] ?? "";
    parts[4] = `${signature.startsWith("a") ? "b" : "a"}${signature.slice(1)}`;
    expect(await verifyAndExtractWorkspaceId(token, secret)).toBe("app-uuid");
    expect(
      await verifyAndExtractWorkspaceId(token, "different-secret"),
    ).toBeNull();
    expect(
      await verifyAndExtractWorkspaceId(parts.join("."), secret),
    ).toBeNull();
    expect(
      await verifyAndExtractWorkspaceId(
        await createWorkspaceToken("app-uuid", secret, -1),
        secret,
      ),
    ).toBeNull();
  });
});
