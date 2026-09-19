import { describe, it, expect } from "vitest";
import { env, createExecutionContext } from "cloudflare:test";
import worker from "../../src/index.js";
import { createPreviewToken } from "../../src/tokens.js";

describe("Worker routing and self-routing token integration", () => {
  const previewId = "prv_0191ebc6_445a_7981_9fbf_123456789abc";
  const signingSecret = "test-secret";

  it("enforces Bearer authentication on /v1/previews control plane endpoints", async () => {
    const ctx = createExecutionContext();

    // 1. Missing Authorization header
    const reqNoAuth = new Request(`https://bridge.vibeeasy.dev/v1/previews/${previewId}`);
    const respNoAuth = await worker.fetch(reqNoAuth, env as any, ctx);
    expect(respNoAuth.status).toBe(401);
    const jsonNoAuth = (await respNoAuth.json()) as any;
    expect(jsonNoAuth.error).toBe("unauthorized");

    // 2. Invalid Bearer token
    const reqBadAuth = new Request(`https://bridge.vibeeasy.dev/v1/previews/${previewId}`, {
      headers: { Authorization: "Bearer wrong-token" },
    });
    const respBadAuth = await worker.fetch(reqBadAuth, env as any, ctx);
    expect(respBadAuth.status).toBe(401);

    // 3. Valid Bearer token (using ALLOW_INSECURE_TEST_AUTH for local workerd harness)
    const testEnv = {
      ...env,
      ALLOW_INSECURE_TEST_AUTH: "true",
    };
    const reqInspect = new Request(`https://bridge.vibeeasy.dev/v1/previews/${previewId}`);
    const respInspect = await worker.fetch(reqInspect, testEnv as any, ctx);
    expect(respInspect.status).toBe(200);
    const jsonInspect = (await respInspect.json()) as any;
    expect(jsonInspect.preview_id).toBe(previewId);
    expect(jsonInspect.status).toBe("pending");
  });

  it("recovers preview ID from self-routing token and routes /p/:token/*", async () => {
    const ctx = createExecutionContext();
    const testEnv = {
      ...env,
      PREVIEW_SIGNING_SECRET: signingSecret,
      ALLOW_INSECURE_TEST_AUTH: "true",
    };

    // 1. Invalid or tampered token returns 404
    const reqInvalid = new Request("https://bridge.vibeeasy.dev/p/invalid_token/health");
    const respInvalid = await worker.fetch(reqInvalid, testEnv as any, ctx);
    expect(respInvalid.status).toBe(404);
    const textInvalid = await respInvalid.text();
    expect(textInvalid).toContain("Invalid or unauthorized preview token");

    // 2. Valid token for non-existent session returns 404
    const validToken = await createPreviewToken(previewId, signingSecret);
    const reqNotFound = new Request(`https://bridge.vibeeasy.dev/p/${validToken}/health`);
    const respNotFound = await worker.fetch(reqNotFound, testEnv as any, ctx);
    const textNotFound = await respNotFound.text();
    expect(respNotFound.status).toBe(404);
    expect(textNotFound).toContain("Preview session not found");

    // 3. Seed pending fence in DO, then request returns 503
    const doId = env.Sandbox.idFromName(previewId);
    const stub = env.Sandbox.get(doId);
    const { runInDurableObject } = await import("cloudflare:test");
    await runInDurableObject(stub, async (_instance, state) => {
      const { GenerationFenceManager } = await import("../../src/fence.js");
      const fm = new GenerationFenceManager(state.storage);
      fm.evaluateFence(previewId, 1, "start", "fingerprint", validToken);
    });

    const reqPreview = new Request(`https://bridge.vibeeasy.dev/p/${validToken}/health`);
    const respPreview = await worker.fetch(reqPreview, testEnv as any, ctx);
    expect(respPreview.status).toBe(503);
    const textPreview = await respPreview.text();
    expect(textPreview).toContain("Preview is not ready");
  });

  it("returns 404 for unrecognized routes", async () => {
    const ctx = createExecutionContext();
    const req = new Request("https://bridge.vibeeasy.dev/unknown/endpoint");
    const resp = await worker.fetch(req, env as any, ctx);
    expect(resp.status).toBe(404);
  });
});
