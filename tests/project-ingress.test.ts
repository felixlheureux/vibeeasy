import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import ingress from "../apps/preview/src/index.js";

it.each([
  "prj-01m48rhsm5f8hrgp51d2dtg96a.apps.vibeeasy.dev",
  "prj_01m48rhsm5f8hrgp51d2dtg96a.vibeeasy.dev",
  "p-01m48rhsm5f8hrgp51d2dtg96a.vibeeasy.dev",
  "prj_invalid.vibeeasy.dev",
  "prj_01m48rhsm5f8hrgp51d2dtg96a.apps.vibeeasy.dev",
])("rejects %s before any provider call", async (host) => {
  const request = new Request(`https://${host}/`);
  const preview = new Response("preview boundary");
  const platform = vi.fn(async () => preview);
  expect(
    await ingress.fetch(request, {
      PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
      PREVIEW_HOST_PREFIX: "prj-",
      PLATFORM: { fetch: platform },
    }),
  ).toMatchObject({ status: 404 });
  expect(platform).not.toHaveBeenCalled();
});

it("forwards only the canonical dedicated preview origin to Platform", async () => {
  const project = formatProjectId(newUuidV7());
  const request = new Request(
    `https://prj-${project.slice(4)}.preview.vibeeasy.dev/`,
  );
  const response = new Response("preview boundary");
  const platform = vi.fn(async () => response);
  expect(
    await ingress.fetch(request, {
      PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
      PREVIEW_HOST_PREFIX: "prj-",
      PLATFORM: { fetch: platform },
    }),
  ).toBe(response);
  expect(platform).toHaveBeenCalledExactlyOnceWith(request);
});
