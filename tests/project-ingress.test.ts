import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import ingress from "../apps/preview/src/index.js";

it.each([
  `prj-${formatProjectId(newUuidV7()).slice(4)}.preview.vibeeasy.dev`,
  "prj-01m48rhsm5f8hrgp51d2dtg96a.apps.vibeeasy.dev",
  "prj_01m48rhsm5f8hrgp51d2dtg96a.vibeeasy.dev",
  "p-01m48rhsm5f8hrgp51d2dtg96a.vibeeasy.dev",
  "prj_invalid.vibeeasy.dev",
  "prj_01m48rhsm5f8hrgp51d2dtg96a.apps.vibeeasy.dev",
])(
  "refuses retired ingress %s without forwarding or redirect",
  async (host) => {
    const platform = vi.fn(() => {
      throw new Error("Retired ingress reached Platform");
    });
    for (const upgrade of [false, true]) {
      const request = new Request(`https://${host}/s/v2.old-token/`, {
        headers: {
          Cookie: "__Host-ve_preview=old",
          ...(upgrade ? { Upgrade: "websocket", Connection: "Upgrade" } : {}),
        },
      });
      // Model an old deployment binding without adding it to the retired contract.
      const response: Response = Reflect.apply(ingress.fetch, ingress, [
        request,
        { PLATFORM: { fetch: platform } },
      ]);
      expect(response.status).toBe(404);
      expect(response.headers.has("Location")).toBe(false);
      expect(response.headers.has("Set-Cookie")).toBe(false);
      await response.body?.cancel();
    }
    expect(platform).not.toHaveBeenCalled();
  },
);
