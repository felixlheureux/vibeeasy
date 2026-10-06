import {
  newId,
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
const url = `https://${project}.apps.vibeeasy.dev/a?b=1`;
const setup = () => {
  const fetch = vi.fn(
    async (request: Request) =>
      new Response(`${request.method} ${new URL(request.url).pathname}`),
  );
  const get = vi.fn(() => ({ fetch }));
  const head = vi.fn(
    async (
      _key: string,
    ): Promise<{ customMetadata: Record<string, string> } | null> => ({
      customMetadata: { ...metadata },
    }),
  );
  return {
    fetch,
    get,
    head,
    env: {
      APPS_DOMAIN: "apps.vibeeasy.dev",
      DISPATCHER: { get },
      PRODUCTION_ROUTES: { head },
    },
  };
};
it("reads current R2 metadata on every request and forwards to its exact candidate without control-plane bindings", async () => {
  const f = setup();
  expect(
    await (
      await dispatch.fetch(new Request(url, { method: "POST" }), f.env)
    ).text(),
  ).toBe("POST /a");
  expect(f.head).toHaveBeenCalledWith(productionRouteKey(project));
  expect(f.get).toHaveBeenCalledWith(metadata.script);
  const next = newId("deployment");
  f.head.mockResolvedValue({
    customMetadata: {
      ...metadata,
      deployment: next,
      script: productionCandidateScriptName(project, next),
      generation: "2",
    },
  });
  await dispatch.fetch(new Request(url), f.env);
  expect(f.get).toHaveBeenLastCalledWith(
    productionCandidateScriptName(project, next),
  );
  expect(f.head).toHaveBeenCalledTimes(2);
});
it("rejects unrelated hosts without reading storage", async () => {
  const f = setup();
  expect(
    (await dispatch.fetch(new Request("https://api.apps.vibeeasy.dev/"), f.env))
      .status,
  ).toBe(404);
  expect(f.head).not.toHaveBeenCalled();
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
  if (kind === "missing") f.head.mockResolvedValue(null);
  else if (kind === "wrong_project")
    f.head.mockResolvedValue({
      customMetadata: { ...metadata, project: newId("project") },
    });
  else if (kind === "wrong_script")
    f.head.mockResolvedValue({
      customMetadata: { ...metadata, script: "latest" },
    });
  else if (kind === "malformed")
    f.head.mockResolvedValue({
      customMetadata: { ...metadata, generation: "01" },
    });
  else if (kind === "storage_unavailable")
    f.head.mockRejectedValue(new Error("untrusted storage data"));
  else f.fetch.mockRejectedValue(new Error("untrusted customer data"));
  const result = await dispatch.fetch(new Request(url), f.env);
  expect(result.status).toBe(kind === "missing" ? 404 : 502);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.text()).not.toContain("untrusted");
  expect(f.get).toHaveBeenCalledTimes(kind === "candidate_missing" ? 1 : 0);
});
