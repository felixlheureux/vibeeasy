import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import {
  createWorkspaceCoordinator,
  withProjectLease,
} from "../../../src/ide/coordinator-client.js";
import type { WorkspaceRuntime } from "../../../src/ide/runtime.js";
import { HeadlessIdeService } from "../../../src/ide/service.js";
import { ProjectsService } from "../../../src/projects/service.js";
import type { LeaseState } from "../../../src/sandbox/coordinator-lease.js";
import {
  readWorkspaceFile,
  writeWorkspaceFile,
} from "../../../src/sandbox/files.js";
import {
  executionEnvironment,
  SUPERVISOR,
} from "../../../src/sandbox/native-io.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";

it("preserves unsaved native source and physical generation across settled edits", async () => {
  const db = createDb(inject("databaseUrl"));
  const id = newUuidV7();
  const workspaceId = newUuidV7();
  const userId = newUuidV7();
  const projectId = formatProjectId(id);
  const actor = { userId };
  const compute = env.PROJECT_SANDBOX.getByName(id);
  const coordinator = env.PROJECT_COORDINATOR.getByName(id);
  // Keep native inactivity from ending this owned fixture while assertions run.
  const hold = crypto.randomUUID();
  const source = "unsaved unique marker\nrepeat repeat\n";
  try {
    await db.insert(schema.user).values({
      id: userId,
      name: "Lease fixture",
      email: `${userId}@example.com`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Lease fixture",
      slug: `lease-${workspaceId}`,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId, role: "owner" });
    await db
      .insert(schema.projects)
      .values({ id, workspaceId, name: "Lease fixture", slug: "lease" });
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId: id,
      fullName: `vibeeasy/project-${id}`,
      providerRepositoryNumber: 123,
    });
    await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
      const owned = getProjectSandbox(env, id);
      await owned.ensureCompute();
      await writeWorkspaceFile(
        owned,
        "unsaved.txt",
        new TextEncoder().encode(source),
      );
    });
    const generation = async () => {
      const result = await withProjectLease(
        env.PROJECT_COORDINATOR,
        id,
        async () =>
          getProjectSandbox(env, id).runCommand({
            argv: [
              "node",
              SUPERVISOR,
              "generation",
              JSON.stringify({ token: crypto.randomUUID() }),
            ],
            cwd: "/workspace",
            env: executionEnvironment(),
            deadlineMs: Date.now() + 10_000,
            maxOutputBytes: 4096,
          }),
      );
      expect(result).toMatchObject({
        kind: "result",
        exit_code: 0,
        execution_outcome: "completed",
      });
      if (result.kind !== "result")
        throw new Error("Generation probe not started");
      const value = JSON.parse(result.stdout).generation;
      expect(value).toMatch(/^[0-9a-f-]{36}$/);
      return value;
    };
    const originalGeneration = await generation();
    const projects = new ProjectsService(db, {
      ensureRepository: async () => {
        throw new Error("Unexpected provisioning");
      },
    });
    // Hydration is outside this regression. Source I/O uses the actual native
    // descriptor-pinned path; authorization/repository lookup use PostgreSQL.
    const runtime = {
      readFile: async (_id, _source, path) =>
        readWorkspaceFile(getProjectSandbox(env, id), path),
      writeFile: async (_id, _source, path, bytes) =>
        writeWorkspaceFile(getProjectSandbox(env, id), path, bytes),
    } satisfies Pick<WorkspaceRuntime, "readFile" | "writeFile">;
    const service = new HeadlessIdeService(
      db,
      projects,
      runtime as WorkspaceRuntime,
      createWorkspaceCoordinator(env.PROJECT_COORDINATOR),
      {
        issuePreviewUrl: async () => {
          throw new Error("Unexpected preview issuance");
        },
      },
    );
    for (const [old_text, code] of [
      ["missing", "edit.context_not_found"],
      ["repeat", "edit.context_ambiguous"],
    ]) {
      await expect(
        service.editFile(actor, projectId, {
          path: "unsaved.txt",
          old_text,
          new_text: "replacement",
        }),
      ).rejects.toMatchObject({ code, definition: { retry: "inspect_first" } });
      expect(
        new TextDecoder().decode(
          await service.readFile(actor, projectId, "unsaved.txt"),
        ),
      ).toBe(source);
      await runInDurableObject(coordinator, async (_instance, state) => {
        const lease = await state.storage.get<LeaseState>("lease-queue");
        // Clean idle ownership retains its monotonic epoch.
        expect(lease).toMatchObject({ active: null, needsRecycle: false });
      });
      expect(await generation()).toBe(originalGeneration);
    }
    expect(
      await service.editFile(actor, projectId, {
        path: "unsaved.txt",
        old_text: "unique",
        new_text: "unique",
      }),
    ).toMatchObject({ changed: false, replacements: 0 });
    const owner = await coordinator.acquire(crypto.randomUUID());
    if (owner.status !== "acquired")
      throw new Error("Clean lease not available");
    expect(await coordinator.sourceGeneration(owner.token)).toBe(0);
    await coordinator.release(owner.token);
    expect(await generation()).toBe(originalGeneration);
    expect(
      new TextDecoder().decode(
        await service.readFile(actor, projectId, "unsaved.txt"),
      ),
    ).toBe(source);
  } finally {
    try {
      await compute.destroyCompute({
        purpose: "owned_test_reset",
        correlationId: hold,
      });
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    } finally {
      await db.$client.end();
    }
  }
});
