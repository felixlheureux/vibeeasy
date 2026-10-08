import { formatProjectId } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  cloudflareProductionUploadMetadata,
  verifyCloudflareProductionAuthBindings,
} from "./cloudflare-production-bindings.js";
import { liveAppAuthResolver } from "./live-app-auth.js";

it("publishes only the public exact Live verifier and independently rejects altered settings or disabled-account bindings", async () => {
  const root = "0123456789abcdef0123456789abcdef";
  const projectId = "01995b6f-0000-7000-8000-000000000004";
  const auth = await liveAppAuthResolver(root, "apps.test")(projectId);
  const metadata = cloudflareProductionUploadMetadata(
    undefined,
    "account",
    { main_module: "index.js", compatibility_date: "2026-10-01" },
    auth,
  );
  const verifier = metadata.bindings.find(
    (b) => b.name === "VIBEEASY_INTERNAL_ACCOUNTS",
  );
  expect(verifier).toEqual({
    type: "plain_text",
    name: "VIBEEASY_INTERNAL_ACCOUNTS",
    text: auth.verifier,
  });
  expect(JSON.parse(auth.verifier ?? "")).toEqual({
    version: 1,
    project_id: formatProjectId(projectId),
    target: "live",
    origin: auth.origin,
    public_key: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
  });
  expect(auth.verifier).not.toContain(auth.secret);
  expect(JSON.stringify(metadata)).not.toContain(root);
  expect(() =>
    verifyCloudflareProductionAuthBindings(auth, metadata),
  ).not.toThrow();
  for (const bindings of [
    metadata.bindings.filter((b) => b.name !== "VIBEEASY_INTERNAL_ACCOUNTS"),
    metadata.bindings.map((b) =>
      b.name === "VIBEEASY_INTERNAL_ACCOUNTS"
        ? { ...b, text: "different verifier" }
        : b,
    ),
    [
      ...metadata.bindings,
      {
        type: "plain_text",
        name: "VIBEEASY_INTERNAL_ACCOUNTS",
        text: auth.verifier ?? "",
      },
    ],
  ]) {
    expect(() =>
      verifyCloudflareProductionAuthBindings(auth, { bindings }),
    ).toThrow();
  }
  expect(() =>
    verifyCloudflareProductionAuthBindings(undefined, metadata),
  ).toThrow();
  const disabled = cloudflareProductionUploadMetadata(undefined, "account", {
    main_module: "index.js",
    compatibility_date: "2026-10-01",
  });
  expect(disabled.bindings).toEqual([]);
});
