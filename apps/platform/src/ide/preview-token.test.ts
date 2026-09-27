import { resolveRuntimeConfig } from "@vibeeasy/config";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import {
  createPreviewToken,
  createPreviewUrlIssuer,
  createWorkspaceToken,
  verifyAndExtractWorkspaceId,
  verifyPreviewToken,
} from "./preview-token.js";

describe("signed Sandbox preview tokens", () => {
  const secret = "preview-secret-at-least-thirty-two-bytes";

  it("accepts the signed project ID and refuses tampering, another secret, and expiry (v1)", async () => {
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

  it("enforces project and purpose scoping on v2 preview tokens", async () => {
    const projectA = formatProjectId(newUuidV7());
    const projectB = formatProjectId(newUuidV7());

    const tokenA = await createPreviewToken(projectA, secret, {
      ttlSeconds: 60,
      purpose: "preview",
    });

    // 1. Matches exact project and purpose
    const claims = await verifyPreviewToken(tokenA, secret, {
      expectedProjectId: projectA,
      expectedPurpose: "preview",
    });
    expect(claims).not.toBeNull();
    expect(claims?.projectId).toBe(projectA);
    expect(claims?.purpose).toBe("preview");

    // 2. Fails when verified against a different project
    expect(
      await verifyPreviewToken(tokenA, secret, {
        expectedProjectId: projectB,
        expectedPurpose: "preview",
      }),
    ).toBeNull();

    // 3. Fails when verified against wrong purpose
    expect(
      await verifyPreviewToken(tokenA, secret, {
        expectedProjectId: projectA,
        expectedPurpose: "download",
      }),
    ).toBeNull();

    // 4. Token created with non-preview purpose fails preview expectation
    const otherPurposeToken = await createPreviewToken(projectA, secret, {
      purpose: "other_action",
    });
    expect(
      await verifyPreviewToken(otherPurposeToken, secret, {
        expectedProjectId: projectA,
        expectedPurpose: "preview",
      }),
    ).toBeNull();

    // 5. Tampering with signature fails
    const parts = tokenA.split(".");
    expect(parts.length).toBe(6);
    const sig = parts[5] ?? "";
    parts[5] = `${sig.startsWith("a") ? "b" : "a"}${sig.slice(1)}`;
    expect(await verifyPreviewToken(parts.join("."), secret)).toBeNull();

    // 6. Expired token fails
    const expiredToken = await createPreviewToken(projectA, secret, {
      ttlSeconds: -10,
    });
    expect(await verifyPreviewToken(expiredToken, secret)).toBeNull();
  });

  it("issues per-project preview URL when previewBaseHost is configured", async () => {
    const internalProjectId = newUuidV7();
    const projectId = formatProjectId(internalProjectId);
    const issuer = createPreviewUrlIssuer({
      sandboxAccessSecret: secret,
      previewBaseHost: "sandbox.vibeeasy.dev",
    });

    const urlStr = await issuer.issuePreviewUrl(internalProjectId);
    const url = new URL(urlStr);

    expect(url.hostname).toBe(
      `project-${projectId.slice(4)}.sandbox.vibeeasy.dev`,
    );
    expect(url.pathname.startsWith("/s/v2.")).toBe(true);

    const token = url.pathname.slice("/s/".length);
    const verified = await verifyPreviewToken(token, secret, {
      expectedProjectId: internalProjectId,
      expectedPurpose: "preview",
    });
    expect(verified?.projectId).toBe(internalProjectId);
  });

  it("uses the configured preview TTL when issuing URLs", async () => {
    const timing = resolveRuntimeConfig({
      preview: { tokenTtlMs: 120_000 },
    }).preview;
    const projectId = newUuidV7();
    const issuedAt = Date.now();
    const issuer = createPreviewUrlIssuer({
      sandboxAccessSecret: secret,
      previewBaseHost: "sandbox.vibeeasy.dev",
      timing,
    });
    const token = new URL(
      await issuer.issuePreviewUrl(projectId),
    ).pathname.slice(3);
    const claims = await verifyPreviewToken(token, secret);
    expect(claims?.expiresAt).toBeGreaterThanOrEqual(
      issuedAt + timing.tokenTtlMs,
    );
    expect(claims?.expiresAt).toBeLessThanOrEqual(
      Date.now() + timing.tokenTtlMs,
    );
  });
});
