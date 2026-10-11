import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { Hono } from "hono";
import { expect, it, vi } from "vitest";
import { createIdeHttp } from "../ide/http.js";
import { createBrowserHttp } from "./http.js";

it("serializes only safe workspace/browser results even when services return private navigation fields", async () => {
  const projectId = formatProjectId(newUuidV7());
  const navigation = `https://prj-${projectId.slice(4)}.preview.vibeeasy.dev/s/private-token`;
  const observation = {
    title: "Working application",
    elements: [{ role: "button", name: "Save" }],
    elements_truncated: false,
    events: [],
    next_cursor: "cursor",
    gap: false,
    truncated: false,
  };
  const ide = {
    ensure: vi.fn(async () => ({
      workspace: { status: "ready" },
      development_process: { status: "running" },
      preview: { status: "available", reason: "none" },
      preview_url: navigation,
    })),
  };
  const browser = {
    inspect: vi.fn(async () => ({ ...observation, url: navigation })),
    interact: vi.fn(async () => ({ status: "applied", url: navigation })),
  };
  const actor = { userId: newUuidV7() };
  const app = new Hono();
  app.route(
    "/",
    createIdeHttp(async (_c, action) => action(ide as never, actor)),
  );
  app.route(
    "/",
    createBrowserHttp(async (_c, action) => action(browser as never, actor)),
  );
  for (const [path, init, expected] of [
    [
      "workspace/ensure",
      { method: "POST", headers: { "Idempotency-Key": "fixture-ensure" } },
      {
        workspace: { status: "ready" },
        development_process: { status: "running" },
        preview: { status: "available", reason: "none" },
      },
    ],
    ["browser/inspect", {}, observation],
    [
      "browser/interact",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: { kind: "navigate", path: "/" } }),
      },
      { status: "applied" },
    ],
  ] as const) {
    const response = await app.request(`/${projectId}/${path}`, init);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual(expected);
    expect(JSON.stringify(body)).not.toMatch(
      /preview\.vibeeasy\.dev|private-token|preview_url|"url"/,
    );
  }
  expect(ide.ensure).toHaveBeenCalledOnce();
  expect(browser.interact).toHaveBeenCalledOnce();

  // Application-authored text remains untrusted data, without a global scrubber.
  browser.inspect.mockResolvedValueOnce({
    ...observation,
    title: navigation,
    url: navigation,
  });
  const untrusted = await app.request(`/${projectId}/browser/inspect`);
  expect(await untrusted.json()).toEqual({ ...observation, title: navigation });
});
