import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { liveAppAuthResolver } from "../../src/deployments/live-app-auth.js";

it("preserves the exact historical Live public-verifier vector in workerd without projecting it to new runtime inputs", async () => {
  const projectId = parseProjectId(
    formatProjectId("01995b6f-0000-7000-8000-000000000004"),
  );
  const auth = await liveAppAuthResolver(
    "0123456789abcdef0123456789abcdef",
    "apps.test",
  )(projectId);
  expect(Object.keys(auth)).toEqual(["secret", "origin", "legacyVerifier"]);
  // Independent node:crypto hkdfSync/RFC8410 public-key vector from the retired protocol.
  expect(JSON.parse((await auth.legacyVerifier?.()) ?? "")).toEqual({
    version: 1,
    project_id: formatProjectId(projectId),
    target: "live",
    origin: auth.origin,
    public_key: "XdPrDdwFKzR2Cyi1Tss9YxyKe0sHThg7fe7YzhG5x38",
  });
});
