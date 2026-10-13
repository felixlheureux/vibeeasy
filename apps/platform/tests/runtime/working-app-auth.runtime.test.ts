import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";

it("fails closed before runtime contact when the ordinary App session root is missing", async () => {
  const sandbox = vi.fn(() => {
    throw new Error("Runtime contact before valid auth inputs");
  });
  const runtime = new CloudflareWorkspaceRuntime(
    { ...env, VIBEEASY_APP_AUTH_ROOT_SECRET: undefined },
    sandbox,
  );
  await expect(
    runtime.ensure(
      newUuidV7(),
      {
        branch: "vibeeasy/dev",
        databaseEnabled: true,
        accountsEnabled: true,
        template: {
          versionId: newUuidV7(),
          sourceRef: "unused",
          bootstrapAllowed: true,
        },
      },
      true,
    ),
  ).rejects.toMatchObject({
    code: "workspace.unavailable",
    cause: { message: "app_auth_root_missing" },
  });
  expect(sandbox).not.toHaveBeenCalled();
});
