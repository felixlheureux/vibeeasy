import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import ingress from "../apps/preview/src/index.js";

it("serves canonical first-level production hosts while Platform is unavailable", async () => {
  const project = formatProjectId(newUuidV7());
  const request = new Request(`https://${project}.vibeeasy.dev/api/notes`, {
    method: "POST",
    body: "fixture",
  });
  const production = new Response("production");
  const platform = vi.fn(async () => {
    throw new Error("control plane unavailable");
  });
  const dispatch = vi.fn(async () => production);
  expect(
    await ingress.fetch(request, {
      APPS_DOMAIN: "vibeeasy.dev",
      PLATFORM: { fetch: platform },
      DISPATCH: { fetch: dispatch },
    }),
  ).toBe(production);
  expect(dispatch).toHaveBeenCalledExactlyOnceWith(request);
  expect(platform).not.toHaveBeenCalled();
});

it.each([
  "p-01m48rhsm5f8hrgp51d2dtg96a.vibeeasy.dev",
  "prj_invalid.vibeeasy.dev",
  "prj_01m48rhsm5f8hrgp51d2dtg96a.apps.vibeeasy.dev",
])("keeps %s out of production dispatch", async (host) => {
  const request = new Request(`https://${host}/`);
  const preview = new Response("preview boundary");
  const platform = vi.fn(async () => preview);
  const dispatch = vi.fn(async () => new Response("unexpected"));
  expect(
    await ingress.fetch(request, {
      APPS_DOMAIN: "vibeeasy.dev",
      PLATFORM: { fetch: platform },
      DISPATCH: { fetch: dispatch },
    }),
  ).toBe(preview);
  expect(dispatch).not.toHaveBeenCalled();
  expect(platform).toHaveBeenCalledExactlyOnceWith(request);
});
