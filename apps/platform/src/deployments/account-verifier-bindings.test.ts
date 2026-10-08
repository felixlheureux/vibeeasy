import { expect, it, vi } from "vitest";
import {
  cloudflareProductionUploadMetadata,
  verifyCloudflareProductionAuthBindings,
} from "./cloudflare-production-bindings.js";
import { liveAppAuthResolver } from "./live-app-auth.js";

it("uploads only session secret/origin and inspects exact historical verifier without granting signing or upload authority", async () => {
  const root = "0123456789abcdef0123456789abcdef";
  const auth = await liveAppAuthResolver(
    root,
    "apps.test",
  )("01995b6f-0000-7000-8000-000000000004");
  const legacyVerifier = vi.fn(auth.legacyVerifier);
  const input = { ...auth, legacyVerifier };
  const metadata = cloudflareProductionUploadMetadata(
    undefined,
    "account",
    {
      main_module: "index.js",
      compatibility_date: "2026-10-01",
    },
    input,
  );
  expect(metadata.bindings.map((b) => b.name)).toEqual([
    "BETTER_AUTH_SECRET",
    "VIBEEASY_APP_ORIGIN",
  ]);
  expect(legacyVerifier).not.toHaveBeenCalled();
  expect(JSON.stringify(metadata)).not.toContain(root);
  expect(await verifyCloudflareProductionAuthBindings(input, metadata)).toBe(2);
  expect(legacyVerifier).not.toHaveBeenCalled();
  const historical = {
    name: "VIBEEASY_INTERNAL_ACCOUNTS",
    type: "plain_text",
    text: await auth.legacyVerifier?.(),
  };
  const bindings = [...metadata.bindings, historical];
  expect(
    await verifyCloudflareProductionAuthBindings(input, { bindings }),
  ).toBe(3);
  expect(legacyVerifier).toHaveBeenCalledTimes(1);
  for (const changed of [
    [...metadata.bindings, { ...historical, text: "wrong" }],
    [...metadata.bindings, { ...historical, type: "secret_text" }],
    [...bindings, historical],
    bindings.filter((b) => b.name !== "BETTER_AUTH_SECRET"),
    bindings.map((b) =>
      b.name === "BETTER_AUTH_SECRET" ? { ...b, type: "plain_text" } : b,
    ),
    bindings.map((b) =>
      b.name === "VIBEEASY_APP_ORIGIN"
        ? { ...b, text: "https://wrong.test" }
        : b,
    ),
  ])
    await expect(
      verifyCloudflareProductionAuthBindings(input, { bindings: changed }),
    ).rejects.toThrow();
  await expect(
    verifyCloudflareProductionAuthBindings(
      { secret: auth.secret, origin: auth.origin },
      { bindings },
    ),
  ).rejects.toThrow();
  await expect(
    verifyCloudflareProductionAuthBindings(undefined, { bindings }),
  ).rejects.toThrow();
  expect(
    cloudflareProductionUploadMetadata(undefined, "account", {
      main_module: "index.js",
      compatibility_date: "2026-10-01",
    }).bindings,
  ).toEqual([]);
});
