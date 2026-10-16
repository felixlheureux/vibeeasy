import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  readWorkspaceFile,
  writeWorkspaceFile,
} from "../../../src/sandbox/files.js";
import { PROJECT_DIR } from "../../../src/sandbox/processes.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import { leasedNativeSandbox } from "./lease-fixture.js";

it("keeps real native source repairable after a failed dependency install", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const deadline = new OperationDeadline(90_000);
  const source = {
    branch: "vibeeasy/dev",
    databaseEnabled: false,
    accountsEnabled: false,
    template: {
      versionId: BASIC_VERSION_ID,
      sourceRef: BASIC_SOURCE_REF,
      bootstrapAllowed: true,
      continuityBootstrapAllowed: true,
    },
  };
  const manager = new WorkspaceManager();
  try {
    await manager.prepare(sandbox, source, { deadline });
    const markerBytes = await sandbox.readFile(
      "/workspace/.vibeeasy-prepared.json",
      8192,
      deadline.deadlineMs,
    );
    if (!markerBytes) throw new Error("source marker was not written");
    expect(JSON.parse(new TextDecoder().decode(markerBytes))).toMatchObject({
      dependencies: false,
    });
    expect(
      (await sandbox.exists(`${PROJECT_DIR}/node_modules`, deadline.deadlineMs))
        .exists,
    ).toBe(false);
    expect(
      (
        await sandbox.exists(
          "/workspace/.vibeeasy/d1/v3/d1",
          deadline.deadlineMs,
        )
      ).exists,
    ).toBe(false);
    expect(await sandbox.inspectRole("dev", deadline.deadlineMs)).toBeNull();
    expect(
      await sandbox.inspectRole("semantic", deadline.deadlineMs),
    ).toBeNull();

    const original = await readWorkspaceFile(sandbox, "package.json", deadline);
    if (!original) throw new Error("Basic package.json is missing");
    await writeWorkspaceFile(
      sandbox,
      "package.json",
      new TextEncoder().encode("{ invalid package"),
      deadline,
    );
    await expect(manager.ensure(sandbox, source, { deadline })).rejects.toThrow(
      /pnpm install failed/,
    );
    expect(
      new TextDecoder().decode(
        await readWorkspaceFile(sandbox, "package.json", deadline),
      ),
    ).toBe("{ invalid package");
    await writeWorkspaceFile(sandbox, "package.json", original, deadline);
    expect(await readWorkspaceFile(sandbox, "package.json", deadline)).toEqual(
      original,
    );
    expect(await sandbox.inspectRole("dev", deadline.deadlineMs)).toBeNull();
    expect(
      await sandbox.inspectRole("semantic", deadline.deadlineMs),
    ).toBeNull();
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}, 90_000);
