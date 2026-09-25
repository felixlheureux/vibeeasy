import { describe, expect, it } from "vitest";
import {
  createWorkspaceToken,
  verifyAndExtractWorkspaceId,
} from "./preview-token.js";

describe("signed Sandbox preview tokens", () => {
  it("accepts the signed project ID and refuses tampering, another secret, and expiry", async () => {
    const secret = "preview-secret-at-least-thirty-two-bytes";
    const token = await createWorkspaceToken("project-uuid", secret, 60);
    const parts = token.split(".");
    const signature = parts[4] ?? "";
    parts[4] = `${signature.startsWith("a") ? "b" : "a"}${signature.slice(1)}`;
    expect(await verifyAndExtractWorkspaceId(token, secret)).toBe(
      "project-uuid",
    );
    expect(
      await verifyAndExtractWorkspaceId(token, "different-secret"),
    ).toBeNull();
    expect(
      await verifyAndExtractWorkspaceId(parts.join("."), secret),
    ).toBeNull();
    expect(
      await verifyAndExtractWorkspaceId(
        await createWorkspaceToken("project-uuid", secret, -1),
        secret,
      ),
    ).toBeNull();
  });
});
