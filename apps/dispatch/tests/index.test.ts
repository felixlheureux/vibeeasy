import {
  newId,
  productionApplicationUrl,
  productionCandidateScriptName,
  productionRouteKey,
} from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import dispatch from "../src/index.js";

const project = newId("project"),
  deployment = newId("deployment");
const metadata = {
  version: "1",
  project,
  deployment,
  script: productionCandidateScriptName(project, deployment),
  fingerprint: "a".repeat(64),
  generation: "1",
};
const url = `${productionApplicationUrl(project, "apps.vibeeasy.dev")}/a?b=1`;
const setup = () => {
  const fetch = vi.fn(
    async (request: Request) =>
      new Response(`${request.method} ${new URL(request.url).pathname}`),
  );
  const get = vi.fn(() => ({ fetch }));
  const read = vi.fn(
    async (_key: string): Promise<string | null> => JSON.stringify(metadata),
  );
  return {
    fetch,
    get,
    read,
    env: {
      APPS_DOMAIN: "apps.vibeeasy.dev",
      DISPATCHER: { get },
      PRODUCTION_ROUTES: { get: read },
    },
  };
};
it("reads KV with the canonical cache policy on every request and forwards to its exact candidate without control-plane bindings", async () => {
  const f = setup();
  expect(
    await (
      await dispatch.fetch(new Request(url, { method: "POST" }), f.env)
    ).text(),
  ).toBe("POST /a");
  expect(f.read).toHaveBeenCalledWith(productionRouteKey(project), {
    type: "text",
    cacheTtl: 30,
  });
  expect(f.get).toHaveBeenCalledWith(metadata.script);
  const next = newId("deployment");
  f.read.mockResolvedValue(
    JSON.stringify({
      ...metadata,
      deployment: next,
      script: productionCandidateScriptName(project, next),
      generation: "2",
    }),
  );
  await dispatch.fetch(new Request(url), f.env);
  expect(f.get).toHaveBeenLastCalledWith(
    productionCandidateScriptName(project, next),
  );
  expect(f.read).toHaveBeenCalledTimes(2);
});
it.each([
  "api.apps.vibeeasy.dev",
  `${project}.vibeeasy.dev`,
  `${project}.apps.vibeeasy.dev`,
  `prj-${project.slice(4)}.preview.vibeeasy.dev`,
  `sub.prj-${project.slice(4)}.apps.vibeeasy.dev`,
])("rejects %s without reading storage", async (host) => {
  const f = setup();
  expect(
    (await dispatch.fetch(new Request(`https://${host}/`), f.env)).status,
  ).toBe(404);
  expect(f.read).not.toHaveBeenCalled();
});
it.each([
  "missing",
  "wrong_project",
  "wrong_script",
  "malformed",
  "storage_unavailable",
  "candidate_missing",
])("%s fails closed without a candidate fallback", async (kind) => {
  const f = setup();
  if (kind === "missing") f.read.mockResolvedValue(null);
  else if (kind === "wrong_project")
    f.read.mockResolvedValue(
      JSON.stringify({ ...metadata, project: newId("project") }),
    );
  else if (kind === "wrong_script")
    f.read.mockResolvedValue(JSON.stringify({ ...metadata, script: "latest" }));
  else if (kind === "malformed")
    f.read.mockResolvedValue(JSON.stringify({ ...metadata, generation: "01" }));
  else if (kind === "storage_unavailable")
    f.read.mockRejectedValue(new Error("untrusted storage data"));
  else f.fetch.mockRejectedValue(new Error("untrusted customer data"));
  const result = await dispatch.fetch(new Request(url), f.env);
  expect(result.status).toBe(kind === "missing" ? 404 : 502);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.text()).not.toContain("untrusted");
  expect(f.get).toHaveBeenCalledTimes(kind === "candidate_missing" ? 1 : 0);
});
