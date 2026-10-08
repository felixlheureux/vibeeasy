import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { expect, inject, it, vi } from "vitest";
import { liveAppAuthResolver } from "../../src/deployments/live-app-auth.js";
import { productionD1Name } from "../../src/deployments/production-database.js";
import { userWorkerCandidateName } from "../../src/deployments/publication.js";
import { DeploymentPublisher } from "../../src/deployments/publisher.js";
import { deriveGeneratedAppAuthSecret } from "../../src/projects/generated-app-auth-secret.js";
import { publicationFixture } from "./support/publication-fixture.js";

it("publishes exactly one candidate with exact checkpoint/artifact/DB and never activates", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "succeeded",
    );
    const input = f.provider.upload.mock.calls[0]?.[0];
    expect(input?.artifact).toEqual(f.artifact);
    expect(input?.payload).toEqual(f.payload);
    expect(input?.database).toMatchObject({
      projectId: f.projectId,
      deploymentId: f.deploymentId,
      checkpointId: f.checkpointId,
      resourceId: f.providerId,
    });
    expect(await f.candidate()).toMatchObject({
      scriptName: userWorkerCandidateName(f.projectId, f.deploymentId),
      artifactFingerprint: f.artifact.fingerprint,
      providerTag: "owned-provider-tag",
    });
    const [project] = await f.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, f.projectId));
    expect(project?.activeDeploymentId).toBeNull();
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "succeeded",
    );
    expect(f.provider.upload).toHaveBeenCalledTimes(1);
    expect(userWorkerCandidateName(f.projectId, newUuidV7())).not.toBe(
      userWorkerCandidateName(f.projectId, f.deploymentId),
    );
  } finally {
    await f.cleanup();
  }
});
it.each(["upload_lost", "persistence_lost"])(
  "%s settles through exact inspection without a second PUT",
  async (kind) => {
    const f = await publicationFixture(inject("databaseUrl"));
    const constraint = `fixture_${f.deploymentId.replaceAll("-", "")}`;
    try {
      const upload = f.provider.upload.getMockImplementation();
      if (!upload) throw new Error("Missing upload");
      f.provider.upload.mockImplementation(async (...args) => {
        await upload(...args);
        if (kind === "persistence_lost")
          await f.db.execute(
            sql.raw(
              `ALTER TABLE deployment_candidates ADD CONSTRAINT "${constraint}" CHECK (deployment_id <> '${f.deploymentId}' OR ready_at IS NULL)`,
            ),
          );
        else throw new Error("provider token and body must never escape");
      });
      expect(
        await f.deploymentService.runPhase(f.deploymentId, "publish"),
      ).toBe("reconciling");
      if (kind === "persistence_lost")
        await f.db.execute(
          sql.raw(
            `ALTER TABLE deployment_candidates DROP CONSTRAINT "${constraint}"`,
          ),
        );
      expect(
        await f.deploymentService.runPhase(f.deploymentId, "publish"),
      ).toBe("succeeded");
      expect(f.provider.upload).toHaveBeenCalledTimes(1);
    } finally {
      await f.db.execute(
        sql.raw(
          `ALTER TABLE deployment_candidates DROP CONSTRAINT IF EXISTS "${constraint}"`,
        ),
      );
      await f.cleanup();
    }
  },
);
it.each(["mismatch", "missing"])(
  "admitted PUT with %s evidence remains inspect-first",
  async (state) => {
    const f = await publicationFixture(inject("databaseUrl"));
    try {
      f.provider.upload.mockImplementation(async () => {
        f.setState(state as "mismatch" | "missing");
        throw new Error("uncertain");
      });
      expect(
        await f.deploymentService.runPhase(f.deploymentId, "publish"),
      ).toBe("reconciling");
      expect(
        await f.deploymentService.runPhase(f.deploymentId, "publish"),
      ).toBe("reconciling");
      expect(f.provider.upload).toHaveBeenCalledTimes(1);
    } finally {
      await f.cleanup();
    }
  },
);
it("lost/partial asset preparation can retry only after proving no script admission", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    f.provider.prepare.mockRejectedValueOnce(
      new Error("asset bucket response lost"),
    );
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "reconciling",
    );
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "failed",
    );
    expect((await f.candidate())?.uploadStartedAt).toBeNull();
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "succeeded",
    );
    expect(f.provider.upload).toHaveBeenCalledTimes(1);
  } finally {
    await f.cleanup();
  }
});
it("a pre-existing conflicting candidate cannot be overwritten or adopted", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    f.setState("mismatch");
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "reconciling",
    );
    expect(await f.deploymentService.runPhase(f.deploymentId, "publish")).toBe(
      "reconciling",
    );
    expect(f.provider.prepare).not.toHaveBeenCalled();
    expect(f.provider.upload).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});
it.each(["before", "during_assets", "during_upload"])(
  "supersession %s skips or retains the inactive owned candidate",
  async (when) => {
    const f = await publicationFixture(inject("databaseUrl"));
    try {
      const supersede = () =>
        f.db
          .update(schema.projects)
          .set({ desiredDeploymentId: null })
          .where(eq(schema.projects.id, f.projectId));
      if (when === "before") await supersede();
      if (when === "during_assets")
        f.provider.prepare.mockImplementation(async () => {
          await supersede();
          return "completion";
        });
      if (when === "during_upload")
        f.provider.upload.mockImplementation(async () => {
          f.setState("ready");
          await supersede();
        });
      expect(
        await f.deploymentService.runPhase(f.deploymentId, "publish"),
      ).toBe(when === "during_assets" ? "failed" : "stopped");
      expect(
        (
          await f.db
            .select()
            .from(schema.deployments)
            .where(eq(schema.deployments.id, f.deploymentId))
        )[0]?.status,
      ).toBe("superseded");
      expect(await f.deploymentService.runPhase(f.deploymentId, "health")).toBe(
        "stopped",
      );
      expect(f.provider.upload).toHaveBeenCalledTimes(
        when === "during_upload" ? 1 : 0,
      );
      if (when === "before") {
        expect(f.read).not.toHaveBeenCalled();
        expect(f.provider.inspect).not.toHaveBeenCalled();
      }
      if (when === "during_upload")
        expect((await f.candidate())?.readyAt).not.toBeNull();
    } finally {
      await f.cleanup();
    }
  },
);
it("duplicate execution callers share one irreversible upload admission", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    await Promise.allSettled([
      f.publisher.execute(f.context),
      new DeploymentPublisher(
        f.db,
        f.provider,
        { read: f.read },
        30_000,
      ).execute(f.context),
    ]);
    expect(f.provider.upload).toHaveBeenCalledTimes(1);
    expect(await f.publisher.reconcile(f.context)).toBe("succeeded");
  } finally {
    await f.cleanup();
  }
});
it("fresh D1 readiness and retained ownership reject changed scope/binding", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    await f.publisher.execute(f.context);
    await f.db
      .update(schema.productionDatabases)
      .set({ providerId: newUuidV7() })
      .where(eq(schema.productionDatabases.projectId, f.projectId));
    await expect(f.publisher.reconcile(f.context)).rejects.toThrow();
    expect(f.provider.upload).toHaveBeenCalledTimes(1);
  } finally {
    await f.cleanup();
  }
});
it("archive retains candidate proof and relational deletion cannot erase provider ownership", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    await f.publisher.execute(f.context);
    await f.db
      .update(schema.projects)
      .set({ archivedAt: new Date() })
      .where(eq(schema.projects.id, f.projectId));
    expect((await f.candidate())?.providerTag).toBe("owned-provider-tag");
    await expect(
      f.db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, f.workspaceId)),
    ).rejects.toThrow();
    expect(await f.publisher.reconcile(f.context)).toBe("succeeded");
    expect(f.provider.upload).toHaveBeenCalledTimes(1);
  } finally {
    await f.cleanup();
  }
});
it("verified provider identity cannot drift on later inspection", async () => {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    await f.publisher.execute(f.context);
    f.provider.inspect.mockImplementation(async () => ({
      status: "ready",
      receipt: { tag: "changed-provider-tag", etag: "changed-etag" },
    }));
    await expect(f.publisher.reconcile(f.context)).rejects.toThrow();
    expect((await f.candidate())?.providerTag).toBe("owned-provider-tag");
    expect(f.provider.upload).toHaveBeenCalledTimes(1);
  } finally {
    await f.cleanup();
  }
});

it.each([false, true])(
  "publishes source-only candidates with retained D1 %s and no database capability",
  async (retain) => {
    const f = await publicationFixture(
      inject("databaseUrl"),
      "1".repeat(32),
      false,
    );
    try {
      if (retain)
        await f.db.insert(schema.productionDatabases).values({
          projectId: f.projectId,
          accountId: f.provider.accountId,
          name: await productionD1Name(
            parseProjectId(formatProjectId(f.projectId)),
            "test",
          ),
          jurisdiction: "none",
          readReplication: "disabled",
          providerId: f.providerId,
          readyAt: new Date(),
        });
      expect(
        await f.deploymentService.runPhase(f.deploymentId, "publish"),
      ).toBe("succeeded");
      const input = f.provider.upload.mock.calls[0]?.[0];
      expect(input).not.toHaveProperty("database");
      expect(input?.artifact.migrationManifest).toEqual([]);
      expect((await f.candidate())?.databaseId).toBeNull();
      expect(await f.publisher.reconcile(f.context)).toBe("succeeded");
      const databases = await f.db
        .select()
        .from(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, f.projectId));
      expect(databases).toHaveLength(retain ? 1 : 0);
      if (retain) expect(databases[0]?.providerId).toBe(f.providerId);
    } finally {
      await f.cleanup();
    }
  },
);

it.each([false, true])(
  "publication derives runtime auth only from PostgreSQL Accounts=%s without persisting/building it",
  async (accountsEnabled) => {
    const f = await publicationFixture(inject("databaseUrl"));
    try {
      await f.db
        .update(schema.projects)
        .set({ accountsEnabled })
        .where(eq(schema.projects.id, f.projectId));
      const auth = {
        secret: "s".repeat(43),
        origin: "https://canonical.example",
      };
      const resolve = vi.fn(async (_projectId: string) => auth);
      const publisher = new DeploymentPublisher(
        f.db,
        f.provider,
        { read: f.read },
        30_000,
        resolve,
      );
      if (accountsEnabled) {
        await expect(f.publisher.execute(f.context)).rejects.toThrow();
        expect(f.provider.inspect).not.toHaveBeenCalled();
      }
      await publisher.execute(f.context);
      expect(resolve).toHaveBeenCalledTimes(accountsEnabled ? 1 : 0);
      const input = f.provider.upload.mock.calls[0]?.[0];
      expect(input?.auth).toEqual(accountsEnabled ? auth : undefined);
      expect(JSON.stringify(input?.artifact)).not.toContain(auth.secret);
      expect(JSON.stringify(input?.payload)).not.toContain(auth.secret);
      expect(f.read.mock.calls[0]).toEqual([
        f.artifact,
        expect.any(AbortSignal),
      ]);
      expect(JSON.stringify(await f.candidate())).not.toContain(auth.secret);
      expect(await publisher.reconcile(f.context)).toBe("succeeded");
      expect(f.provider.upload).toHaveBeenCalledTimes(1);
      expect(resolve.mock.calls.every(([id]) => id === f.projectId)).toBe(true);
    } finally {
      await f.cleanup();
    }
  },
);

it("Live composition requires a valid root, uses the canonical origin and a stable key distinct from Working", async () => {
  const f = await publicationFixture(inject("databaseUrl"), undefined, false);
  try {
    const root = "0123456789abcdef0123456789abcdef";
    const resolve = liveAppAuthResolver(root, "apps.vibeeasy.dev");
    const first = await resolve(f.projectId);
    const next = await resolve(f.projectId);
    expect({ secret: next.secret, origin: next.origin }).toEqual({
      secret: first.secret,
      origin: first.origin,
    });
    expect(await next.legacyVerifier?.()).toBe(await first.legacyVerifier?.());
    expect(first.origin).toBe(
      `https://prj-${formatProjectId(f.projectId).slice(4)}.apps.vibeeasy.dev`,
    );
    expect(
      first.secret ===
        (await deriveGeneratedAppAuthSecret(
          root,
          parseProjectId(formatProjectId(f.projectId)),
          "working",
        )),
    ).toBe(false);
    expect(
      (
        await liveAppAuthResolver(
          "x".repeat(32),
          "apps.vibeeasy.dev",
        )(f.projectId)
      ).secret === first.secret,
    ).toBe(false);
    await f.db
      .update(schema.projects)
      .set({ accountsEnabled: true })
      .where(eq(schema.projects.id, f.projectId));
    for (const resolver of [
      liveAppAuthResolver(undefined, "apps.vibeeasy.dev"),
      liveAppAuthResolver(root, "https://untrusted.example"),
    ]) {
      const publisher = new DeploymentPublisher(
        f.db,
        f.provider,
        { read: f.read },
        30_000,
        resolver,
      );
      await expect(publisher.execute(f.context)).rejects.toThrow();
      expect(f.provider.inspect).not.toHaveBeenCalled();
      expect(await f.candidate()).toBeUndefined();
    }
  } finally {
    await f.cleanup();
  }
});
