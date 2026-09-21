import { describe, expect, it } from "vitest";
import { encodeId, newUuidV7 } from "../src/ids.js";
import {
  appIdFromProductionHost,
  productionScriptName,
} from "../src/production.js";

describe("production routing", () => {
  it("maps the complete public app ID to one script name", () => {
    const appId = `app_${encodeId(newUuidV7())}`;
    expect(productionScriptName(appId)).toBe(`app-${appId.slice(4)}`);
    expect(
      appIdFromProductionHost(
        `${appId}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBe(appId);
  });

  it("refuses other hosts, extra labels, and non-app IDs", () => {
    const appId = `app_${encodeId(newUuidV7())}`;
    expect(
      appIdFromProductionHost(`${appId}.evil.example`, "apps.vibeeasy.dev"),
    ).toBeNull();
    expect(
      appIdFromProductionHost(
        `x.${appId}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBeNull();
    expect(
      appIdFromProductionHost(
        `wsp_${appId.slice(4)}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBeNull();
    expect(() => productionScriptName(appId.toUpperCase())).toThrow();
  });
});
