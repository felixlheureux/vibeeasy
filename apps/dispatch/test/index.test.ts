import { encodeId, newUuidV7, productionScriptName } from "@vibeeasy/protocol";
import { describe, expect, it, vi } from "vitest";
import dispatch from "../src/index.js";

describe("production dispatch", () => {
  const appId = `app_${encodeId(newUuidV7())}`;
  const get = vi.fn(() => ({
    fetch: vi.fn(
      async (request: Request) =>
        new Response(`${request.method} ${new URL(request.url).pathname}`),
    ),
  }));
  const env = { APPS_DOMAIN: "apps.vibeeasy.dev", DISPATCHER: { get } };

  it("forwards an app request to its exact Worker", async () => {
    const response = await dispatch.fetch(
      new Request(`https://${appId}.apps.vibeeasy.dev/a?b=1`, {
        method: "POST",
      }),
      env,
    );
    expect(await response.text()).toBe("POST /a");
    expect(get).toHaveBeenCalledWith(productionScriptName(appId));
  });

  it("does not dispatch requests outside the app hostname pattern", async () => {
    get.mockClear();
    const response = await dispatch.fetch(
      new Request("https://api.apps.vibeeasy.dev/"),
      env,
    );
    expect(response.status).toBe(404);
    expect(get).not.toHaveBeenCalled();
  });
});
