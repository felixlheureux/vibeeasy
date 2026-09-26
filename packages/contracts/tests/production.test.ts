import { describe, expect, it } from "vitest";
import { encodeId, newUuidV7 } from "../src/ids.js";
import {
  productionScriptName,
  projectIdFromProductionHost,
} from "../src/production.js";

describe("production routing", () => {
  it("maps the complete public project ID to one script name", () => {
    const projectId = `prj_${encodeId(newUuidV7())}`;
    expect(productionScriptName(projectId)).toBe(
      `project-${projectId.slice(4)}`,
    );
    expect(
      projectIdFromProductionHost(
        `${projectId}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBe(projectId);
  });

  it("refuses other hosts, extra labels, and non-project IDs", () => {
    const projectId = `prj_${encodeId(newUuidV7())}`;
    expect(
      projectIdFromProductionHost(
        `${projectId}.evil.example`,
        "apps.vibeeasy.dev",
      ),
    ).toBeNull();
    expect(
      projectIdFromProductionHost(
        `x.${projectId}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBeNull();
    expect(
      projectIdFromProductionHost(
        `wsp_${projectId.slice(4)}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBeNull();
    expect(
      projectIdFromProductionHost(
        `app_${projectId.slice(4)}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBeNull();
    expect(() => productionScriptName(projectId.toUpperCase())).toThrow();
  });
});
