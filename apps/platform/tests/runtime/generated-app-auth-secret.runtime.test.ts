import {
  formatProjectId,
  type ProjectInternalId,
  parseProjectId,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { deriveGeneratedAppAuthSecret } from "../../src/projects/generated-app-auth-secret.js";

const root = "0123456789abcdef0123456789abcdef";
const project = parseProjectId(
  formatProjectId("01995b6f-0000-7000-8000-000000000004"),
);

it("matches independent Node HKDF-SHA-256 vectors in actual workerd", async () => {
  // Generated with node:crypto hkdfSync, not the implementation under test.
  expect(await deriveGeneratedAppAuthSecret(root, project, "working")).toBe(
    "Wub1KlQzk6VNVl0Kn95LdE2j_cGPxfooD0PjGIfAnb4",
  );
  expect(await deriveGeneratedAppAuthSecret(root, project, "live")).toBe(
    "h-fqO-bM_KCoa4XseTO7d4sRdb7nwZ-J3WPolzyo2dU",
  );
  const working = await deriveGeneratedAppAuthSecret(root, project, "working");
  expect(await deriveGeneratedAppAuthSecret(root, project, "working")).toBe(
    working,
  );
  expect(working).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(
    await deriveGeneratedAppAuthSecret(`${root} `, project, "working"),
  ).not.toBe(working);
  expect(
    await deriveGeneratedAppAuthSecret(
      root,
      parseProjectId(formatProjectId("01995b6f-0000-7000-8000-000000000005")),
      "working",
    ),
  ).not.toBe(working);
});

it("rejects malformed/alternate Project identities and invalid targets before crypto", async () => {
  for (const invalid of [
    "prj_01k5dpy000e008000000000004",
    "01995B6F-0000-7000-8000-000000000004",
    "01995b6f000070008000000000000004",
    "01995b6f-0000-4000-8000-000000000004",
    "01995b6f-0000-7000-0000-000000000004",
    "not-a-project",
  ]) {
    await expect(
      deriveGeneratedAppAuthSecret(
        root,
        invalid as ProjectInternalId,
        "working",
      ),
    ).rejects.toThrow();
  }
  await expect(
    deriveGeneratedAppAuthSecret(root, project, "other" as "live"),
  ).rejects.toThrow("Invalid generated App auth target");
  await expect(
    deriveGeneratedAppAuthSecret("too-short", project, "working"),
  ).rejects.toThrow("CONFIGURATION:");
});
