import { ControlPanelIdentitySchema } from "@vibeeasy/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContractFailure, getJson, HttpFailure, NetworkFailure } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("browser API boundary", () => {
  it("uses same-origin credentials and forwards cancellation", async () => {
    const fetch = vi.fn(async () => Response.json({ authenticated: true, accountScope: "a".repeat(64) }));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    expect((await getJson("/api/identity", ControlPanelIdentitySchema, controller.signal)).accountScope).toBe("a".repeat(64));
    expect(fetch).toHaveBeenCalledWith("/api/identity", {
      credentials: "same-origin", cache: "no-store", signal: controller.signal,
    });
    await expect(getJson("https://other.example/api/identity", ControlPanelIdentitySchema)).rejects.toThrow(TypeError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed, HTML and empty success without fabricating identity", async () => {
    for (const response of [
      Response.json({ authenticated: true }),
      new Response("<html>login</html>", { headers: { "content-type": "text/html" } }),
      new Response(null, { status: 204 }),
    ]) {
      vi.stubGlobal("fetch", vi.fn(async () => response));
      await expect(getJson("/api/identity", ControlPanelIdentitySchema)).rejects.toBeInstanceOf(ContractFailure);
    }
  });

  it("uses only canonical error fields and keeps malformed errors safe", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      type: "about:blank", status: 403, code: "auth.insufficient_scope",
      title: "Insufficient permission", detail: "Authorize the required access and try again.",
      retry: "after_user_action", next_action: "reauthorize", error_id: "err-safe",
    }, { status: 403, headers: { "content-type": "application/problem+json" } })));
    await expect(getJson("/api/identity", ControlPanelIdentitySchema)).rejects.toMatchObject({
      problem: { code: "auth.insufficient_scope", error_id: "err-safe" },
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("secret", { status: 503 })));
    await expect(getJson("/api/identity", ControlPanelIdentitySchema)).rejects.toBeInstanceOf(HttpFailure);
  });

  it("distinguishes network failure from cancellation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("private network detail"); }));
    await expect(getJson("/api/identity", ControlPanelIdentitySchema)).rejects.toBeInstanceOf(NetworkFailure);
    const controller = new AbortController();
    controller.abort();
    await expect(getJson("/api/identity", ControlPanelIdentitySchema, controller.signal)).rejects.toBeInstanceOf(TypeError);
  });
});
