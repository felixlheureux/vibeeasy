import { describe, expect, it } from "vitest";
import { encodeId, newUuidV7 } from "../src/ids.js";
import { parsePreviewHost } from "../src/preview.js";
import {
  parseProductionRoute,
  productionApplicationUrl,
  productionCandidateScriptName,
  productionRouteBody,
  projectIdFromProductionHost,
} from "../src/production.js";

describe("production routing", () => {
  it("derives public URLs that round-trip through canonical dispatch hosts and rejects URL framing", () => {
    const projectId = `prj_${encodeId(newUuidV7())}`;
    const url = productionApplicationUrl(projectId, "apps.vibeeasy.dev");
    expect(url).toBe(`https://prj-${projectId.slice(4)}.apps.vibeeasy.dev`);
    expect(
      projectIdFromProductionHost(new URL(url).hostname, "apps.vibeeasy.dev"),
    ).toBe(projectId);
    for (const domain of [
      "",
      "apps..invalid",
      "https://apps.invalid",
      "apps.invalid/path",
      "apps.invalid:443",
      "user@apps.invalid",
    ])
      expect(() => productionApplicationUrl(projectId, domain)).toThrow();
  });
  it("maps the complete public project ID to one script name", () => {
    const projectId = `prj_${encodeId(newUuidV7())}`;
    const deploymentId = `dep_${encodeId(newUuidV7())}`;
    expect(productionCandidateScriptName(projectId, deploymentId)).toBe(
      `p-${projectId.slice(4)}-d-${deploymentId.slice(4)}`,
    );
    expect(
      projectIdFromProductionHost(
        `prj-${projectId.slice(4)}.apps.vibeeasy.dev`,
        "apps.vibeeasy.dev",
      ),
    ).toBe(projectId);
  });

  it("rejects legacy, malformed, noncanonical and cross-namespace hosts", () => {
    const projectId = `prj_${encodeId(newUuidV7())}`;
    const payload = projectId.slice(4);
    const host = `prj-${payload}.apps.vibeeasy.dev`;
    expect(parsePreviewHost(host, "preview.vibeeasy.dev", "prj-")).toBeNull();
    for (const invalid of [
      `${projectId}.vibeeasy.dev`,
      `prj-${payload}.vibeeasy.dev`,
      `${projectId}.apps.vibeeasy.dev`,
      `p-${payload}.apps.vibeeasy.dev`,
      `project-${payload}.apps.vibeeasy.dev`,
      `sub.${host}`,
      `prj-${payload}.preview.vibeeasy.dev`,
      "random.apps.vibeeasy.dev",
      host.toUpperCase(),
      `prj-${payload.toUpperCase()}.apps.vibeeasy.dev`,
      `${host}.`,
      `prj-${payload}.apps.vibeeasy.com`,
      `dep-${payload}.apps.vibeeasy.dev`,
      `prj-${"0".repeat(26)}.apps.vibeeasy.dev`,
    ])
      expect(
        projectIdFromProductionHost(invalid, "apps.vibeeasy.dev"),
      ).toBeNull();
    expect(() =>
      productionCandidateScriptName(projectId.toUpperCase(), `dep_${payload}`),
    ).toThrow();
  });
});

it("round-trips strict bounded route JSON and rejects untrusted framing/identity/types", () => {
  const project = `prj_${encodeId(newUuidV7())}`;
  const deployment = `dep_${encodeId(newUuidV7())}`;
  const route = {
    version: "1" as const,
    project,
    deployment,
    script: productionCandidateScriptName(project, deployment),
    fingerprint: "a".repeat(64),
    generation: "9007199254740991",
  };
  expect(parseProductionRoute(productionRouteBody(route), project)).toEqual(
    route,
  );
  for (const raw of [
    "null",
    "[]",
    "{",
    JSON.stringify({ ...route, extra: "field" }),
    JSON.stringify({ ...route, generation: 2 }),
    JSON.stringify({ ...route, fingerprint: 1 }),
    JSON.stringify({ ...route, generation: "9007199254740992" }),
    JSON.stringify({ ...route, generation: "01" }),
    JSON.stringify({ ...route, script: "latest" }),
    JSON.stringify({ ...route, project: `prj_${encodeId(newUuidV7())}` }),
    " ".repeat(513) + productionRouteBody(route),
  ])
    expect(() => parseProductionRoute(raw, project)).toThrow();
});
