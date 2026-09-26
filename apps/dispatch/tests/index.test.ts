import { encodeId, newUuidV7, productionScriptName } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import dispatch from "../src/index.js";

describe("production dispatch", () => {
  const projectId = `prj_${encodeId(newUuidV7())}`;
  const get = vi.fn(() => ({
    fetch: vi.fn(
      async (request: Request) =>
        new Response(`${request.method} ${new URL(request.url).pathname}`),
    ),
  }));
  const env = { APPS_DOMAIN: "apps.vibeeasy.dev", DISPATCHER: { get } };

  it("forwards a project request to its exact Worker", async () => {
    const response = await dispatch.fetch(
      new Request(`https://${projectId}.apps.vibeeasy.dev/a?b=1`, {
        method: "POST",
      }),
      env,
    );
    expect(await response.text()).toBe("POST /a");
    expect(get).toHaveBeenCalledWith(productionScriptName(projectId));
  });

  it("does not dispatch requests outside the project hostname pattern", async () => {
    get.mockClear();
    const response = await dispatch.fetch(
      new Request("https://api.apps.vibeeasy.dev/"),
      env,
    );
    expect(response.status).toBe(404);
    expect(get).not.toHaveBeenCalled();
  });
});
