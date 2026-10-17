import { env } from "cloudflare:test";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { R2SourceRevisionStore } from "../../src/development-source/r2-store.js";

const encoder = new TextEncoder();
const bytes = encoder.encode("saved source\n");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const entry = {
  path: "src/main.ts",
  sha256,
  size: bytes.length,
  executable: false,
  type: "file",
};
const owned: string[] = [];
const project = () => crypto.randomUUID();
function stream(data = bytes) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(data);
      c.close();
    },
  });
}
function fileKey(id: string) {
  return `development-source/v1/${id}/files/${sha256}`;
}
function manifestKey(id: string, revision: string) {
  return `development-source/v1/${id}/manifests/${revision}.json`;
}
afterEach(async () => {
  for (const key of owned.splice(0))
    await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
});

describe("source revision R2 binding", () => {
  it("stores exact bytes and a complete manifest, then reuses a no-op revision", async () => {
    const id = project();
    let opens = 0;
    const store = new R2SourceRevisionStore(env.DEVELOPMENT_SOURCE_BACKUPS);
    const open = async () => {
      opens++;
      return stream();
    };
    const first = await store.ensureRevision(id, [entry], open);
    owned.push(fileKey(id), manifestKey(id, first.revision));
    expect(first.manifest.entries).toEqual([entry]);
    expect(
      new Uint8Array(
        await new Response(
          await store.openFile(id, first.revision, entry.path),
        ).arrayBuffer(),
      ),
    ).toEqual(bytes);
    expect(
      await store.ensureRevision(id, [entry], open, first.revision),
    ).toEqual(first);
    expect(opens).toBe(1);
    await expect(
      store.openFile(project(), first.revision, entry.path),
    ).rejects.toMatchObject({ phase: "manifest_missing" });
  });

  it("reconciles committed lost responses and conditional conflicts", async () => {
    const id = project();
    let lost = true;
    const bucket = new Proxy(env.DEVELOPMENT_SOURCE_BACKUPS, {
      get(target, property) {
        if (property === "put")
          return async (...args: Parameters<R2Bucket["put"]>) => {
            const result = await target.put(...args);
            if (lost && String(args[0]).includes("/files/")) {
              lost = false;
              throw new Error("response_lost");
            }
            return result;
          };
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const store = new R2SourceRevisionStore(bucket);
    const first = await store.ensureRevision(id, [entry], async () => stream());
    owned.push(fileKey(id), manifestKey(id, first.revision));
    expect(lost).toBe(false);
    const reused = await store.ensureRevision(id, [entry], async () => {
      throw new Error("must_not_open");
    });
    expect(reused.revision).toBe(first.revision);
    await env.DEVELOPMENT_SOURCE_BACKUPS.put(fileKey(id), "corrupt");
    await expect(
      store.ensureRevision(id, [entry], async () => stream()),
    ).rejects.toMatchObject({ phase: "object_integrity" });
  });

  it("verifies a conditional null result against the winning object", async () => {
    const id = project();
    const bucket = new Proxy(env.DEVELOPMENT_SOURCE_BACKUPS, {
      get(target, property) {
        if (property === "put")
          return async (...args: Parameters<R2Bucket["put"]>) => {
            const result = await target.put(...args);
            return String(args[0]).includes("/files/") ? null : result;
          };
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const store = new R2SourceRevisionStore(bucket);
    const selected = await store.ensureRevision(id, [entry], async () =>
      stream(),
    );
    owned.push(fileKey(id), manifestKey(id, selected.revision));
    expect(
      new Uint8Array(
        await new Response(
          await store.openFile(id, selected.revision, entry.path),
        ).arrayBuffer(),
      ),
    ).toEqual(bytes);
  });

  it("rejects changed bytes and late stream failure without a manifest", async () => {
    const id = project();
    owned.push(fileKey(id));
    const store = new R2SourceRevisionStore(env.DEVELOPMENT_SOURCE_BACKUPS);
    const changed = new Uint8Array(bytes);
    changed[0] ^= 1;
    await expect(
      store.ensureRevision(id, [entry], async () => stream(changed)),
    ).rejects.toThrow();
    let manifest = await env.DEVELOPMENT_SOURCE_BACKUPS.list({
      prefix: `development-source/v1/${id}/manifests/`,
    });
    expect(manifest.objects).toHaveLength(0);
    await expect(
      store.ensureRevision(
        id,
        [entry],
        async () =>
          new ReadableStream<Uint8Array>({
            pull(c) {
              c.error(new Error("late_native_read_failure"));
            },
          }),
      ),
    ).rejects.toThrow();
    manifest = await env.DEVELOPMENT_SOURCE_BACKUPS.list({
      prefix: `development-source/v1/${id}/manifests/`,
    });
    expect(manifest.objects).toHaveLength(0);
  });

  it("rejects missing file objects and altered manifests", async () => {
    const id = project();
    const store = new R2SourceRevisionStore(env.DEVELOPMENT_SOURCE_BACKUPS);
    const selected = await store.ensureRevision(id, [entry], async () =>
      stream(),
    );
    owned.push(fileKey(id), manifestKey(id, selected.revision));
    await env.DEVELOPMENT_SOURCE_BACKUPS.delete(fileKey(id));
    await expect(
      store.openFile(id, selected.revision, entry.path),
    ).rejects.toMatchObject({ phase: "file_missing" });
    const original = await env.DEVELOPMENT_SOURCE_BACKUPS.get(
      manifestKey(id, selected.revision),
    );
    const length = original?.size ?? 0;
    await original?.body.cancel();
    await env.DEVELOPMENT_SOURCE_BACKUPS.put(
      manifestKey(id, selected.revision),
      "x".repeat(length),
    );
    await expect(
      store.readManifest(id, selected.revision),
    ).rejects.toMatchObject({ phase: "manifest_read" });
  });

  it("rejects late read corruption and cancels the selected stream", async () => {
    const id = project();
    const base = new R2SourceRevisionStore(env.DEVELOPMENT_SOURCE_BACKUPS);
    const selected = await base.ensureRevision(id, [entry], async () =>
      stream(),
    );
    owned.push(fileKey(id), manifestKey(id, selected.revision));
    const bucket = new Proxy(env.DEVELOPMENT_SOURCE_BACKUPS, {
      get(target, property) {
        if (property === "get")
          return async (key: string) => {
            const object = await target.get(key);
            if (!object || !key.includes("/files/")) return object;
            const changed = new Uint8Array(bytes);
            changed[0] ^= 1;
            return { ...object, body: stream(changed) };
          };
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const store = new R2SourceRevisionStore(bucket);
    await expect(
      new Response(
        await store.openFile(id, selected.revision, entry.path),
      ).arrayBuffer(),
    ).rejects.toThrow("source_file_checksum_mismatch");
    const opened = await base.openFile(id, selected.revision, entry.path);
    await opened.cancel();
  });
});
