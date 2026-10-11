import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { newUuidV7, parseProjectId } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { DevelopmentSourceBackupService } from "../../src/development-source-backups/service.js";
import type { Env } from "../../src/env.js";
import { VibeEasyError } from "../../src/errors.js";
import { createControlPanelSourceArchive } from "../../src/http/control-panel-source-archive.js";
import { DevelopmentCheckpointLedger } from "../../src/ide/development-checkpoints.js";
import { ProjectsService } from "../../src/projects/service.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

describe("human checkpoint archive selection on PostgreSQL", () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  let db: ReturnType<typeof createDb>;
  let projects: ProjectsService;
  let env: Env;
  const actor = { userId: newUuidV7() };
  const outsider = { userId: newUuidV7() };
  const workspaceId = newUuidV7();
  const unexpected = vi.fn(() => {
    throw new Error("unexpected compute or mutation");
  });
  const canceled = vi.fn();
  let objectSize = 4;
  const get = vi.fn(async () => ({
    size: objectSize,
    body: new ReadableStream<Uint8Array>(
      {
        pull(c) {
          c.enqueue(new TextEncoder().encode("data"));
          c.close();
        },
        cancel() {
          canceled();
        },
      },
      { highWaterMark: 0 },
    ),
  }));
  const auth = vi.fn(async (request: Request) =>
    Response.json(
      request.headers.get("Cookie") === "valid"
        ? { user: { id: actor.userId } }
        : request.headers.get("Cookie") === "foreign"
          ? { user: { id: outsider.userId } }
          : null,
    ),
  );
  const app = createControlPanelSourceArchive();
  app.onError((error) =>
    Response.json(
      { code: error instanceof VibeEasyError ? error.code : "unexpected" },
      { status: error instanceof VibeEasyError ? error.status : 500 },
    ),
  );
  beforeAll(async () => {
    fixture = await createIsolatedDatabase(inject("databaseUrl"));
    db = createDb(fixture.databaseUrl);
    await db.insert(schema.user).values(
      [actor, outsider].map(({ userId }) => ({
        id: userId,
        name: "Reader",
        email: `${userId}@example.invalid`,
      })),
    );
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Archives", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    projects = new ProjectsService(db, { maxProjectsPerWorkspace: 100 });
    env = {
      HYPERDRIVE: { connectionString: fixture.databaseUrl },
      QUOTA_POLICY: DEFAULT_QUOTA_POLICY,
      BETTER_AUTH_URL: "https://auth.example",
      AUTH: { fetch: auth },
      DEVELOPMENT_SOURCE_BACKUPS: { get, put: unexpected, head: unexpected },
      PROJECT_SANDBOX: {
        get: unexpected,
        getByName: unexpected,
        idFromName: unexpected,
      },
      PROJECT_COORDINATOR: { get: unexpected },
      DEPLOYMENT_WORKFLOW: { create: unexpected },
    } as unknown as Env;
  });
  afterAll(async () => {
    await db?.$client.end();
    await fixture?.dispose();
  });
  const request = (
    id: string,
    headers: Record<string, string> = {},
    suffix = "",
  ) =>
    app.request(
      `https://api.example/projects/${id}/source-archive${suffix}`,
      { headers: { Cookie: "valid", ...headers } },
      env,
    );
  async function project() {
    return projects.create(actor, {
      name: `Archive ${newUuidV7()}`,
      template: "basic",
    });
  }
  async function stage(id: string, size = 4, commitSha = "b".repeat(40)) {
    const operationId = newUuidV7();
    const record = {
      id: crypto.randomUUID(),
      dir: "/workspace/project" as const,
      size,
      sha256: "a".repeat(64),
      format: "tar+zstd/1" as const,
    };
    await new DevelopmentSourceBackupService(db).register(
      parseProjectId(id),
      operationId,
      commitSha,
      record,
    );
    const checkpoint = await new DevelopmentCheckpointLedger(db).stage(
      parseProjectId(id),
      operationId,
      null,
    );
    return { checkpoint, record };
  }
  async function finalize(id: string, checkpointId: string) {
    await new DevelopmentCheckpointLedger(db).finalize(
      parseProjectId(id),
      checkpointId,
    );
  }

  it("denies anonymous, forged, bearer, mixed (including empty Authorization), foreign, missing and noncanonical IDs before R2", async () => {
    const p = await project();
    for (const headers of [
      { Cookie: "" },
      { Cookie: "forged", Origin: "https://api.example" },
      { Cookie: "", Authorization: "Bearer token" },
      { Authorization: "Bearer token" },
      { Authorization: "" },
      { Cookie: "foreign" },
    ]) {
      expect((await request(p.id, headers)).status).toBe(
        headers.Cookie === "foreign" ? 404 : 401,
      );
    }
    expect((await request(`prj_invalid`)).status).toBe(400);
    expect((await request(p.id, {}, "?key=other")).status).toBe(400);
    expect(
      (
        await request(
          (await import("@vibeeasy/contracts")).formatProjectId(newUuidV7()),
        )
      ).status,
    ).toBe(404);
    expect(get).not.toHaveBeenCalled();
    expect(unexpected).not.toHaveBeenCalled();
    expect(
      auth.mock.calls.every(([req]) => !req.headers.has("Authorization")),
    ).toBe(true);
  });
  it("rejects no checkpoint and incomplete history without starter fallback", async () => {
    const p = await project();
    expect((await projects.get(actor, p.id)).checkpoint_available).toBe(false);
    expect(await (await request(p.id)).json()).toEqual({
      code: "source.checkpoint_not_available",
    });
    await stage(p.id);
    expect(await (await request(p.id)).json()).toEqual({
      code: "source.unavailable",
    });
    expect(get).not.toHaveBeenCalled();
  });
  it("streams the exact ready pointer for cold and archived owners, ignoring a newer staged intent and later finalization", async () => {
    const p = await project();
    const first = await stage(p.id);
    await finalize(p.id, first.checkpoint.id);
    const next = await stage(p.id, 4, "c".repeat(40));
    const before = await db.query.projects.findFirst({
      where: eq(schema.projects.id, parseProjectId(p.id)),
    });
    const response = await request(p.id);
    expect(response.status).toBe(200);
    expect(get).toHaveBeenCalledWith(
      `development-source/v1/${first.record.id}.tar.zst`,
    );
    await finalize(p.id, next.checkpoint.id);
    expect(response.headers.get("Content-Length")).toBe("4");
    expect(response.headers.get("X-VibeEasy-Source-Size")).toBe("4");
    expect(response.headers.get("X-VibeEasy-Source-SHA256")).toBe(
      first.record.sha256,
    );
    expect(response.headers.get("X-VibeEasy-Source-Commit")).toBe(
      "b".repeat(40),
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Type")).toBe(
      "application/octet-stream",
    );
    expect(response.headers.has("Content-Encoding")).toBe(false);
    expect([...response.headers.values()].join()).not.toContain(
      first.record.id,
    );
    expect(await response.text()).toBe("data");
    const after = await db.query.projects.findFirst({
      where: eq(schema.projects.id, parseProjectId(p.id)),
    });
    expect(after?.lastActivityAt).toEqual(before?.lastActivityAt);
    expect((await projects.get(actor, p.id)).checkpoint_available).toBe(true);
    await projects.archive(actor, p.id);
    const archived = await request(p.id);
    expect(archived.headers.get("X-VibeEasy-Source-Commit")).toBe(
      "c".repeat(40),
    );
    expect(await archived.text()).toBe("data");
    expect(get).toHaveBeenLastCalledWith(
      `development-source/v1/${next.record.id}.tar.zst`,
    );
    expect(unexpected).not.toHaveBeenCalled();
  });
  it("fails closed on a staged current pointer, oversize archive and mismatched R2 size", async () => {
    const p = await project();
    const s = await stage(p.id);
    await db
      .update(schema.projects)
      .set({ currentDevelopmentCheckpointId: s.checkpoint.id })
      .where(eq(schema.projects.id, parseProjectId(p.id)));
    expect(await (await request(p.id)).json()).toEqual({
      code: "source.unavailable",
    });
    expect(get).not.toHaveBeenCalled();
    await finalize(p.id, s.checkpoint.id);
    objectSize = 5;
    try {
      expect(await (await request(p.id)).json()).toEqual({
        code: "source.unavailable",
      });
      expect(canceled).toHaveBeenCalledOnce();
    } finally {
      objectSize = 4;
    }
    const large = await project();
    const l = await stage(
      large.id,
      DEFAULT_QUOTA_POLICY.workspace.maxSourceArchiveBytes + 1,
    );
    await finalize(large.id, l.checkpoint.id);
    const calls = get.mock.calls.length;
    expect((await request(large.id)).status).toBe(413);
    expect(get.mock.calls.length).toBe(calls);
    expect(unexpected).not.toHaveBeenCalled();
  });
});
