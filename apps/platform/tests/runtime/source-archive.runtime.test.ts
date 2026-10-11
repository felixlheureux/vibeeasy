import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/index.js";
import { SourceBackupStore } from "../../src/sandbox/source-backup-store.js";
import { SOURCE_BACKUP_STORAGE } from "../../src/sandbox/source-backups.js";

const record = () => ({
  id: crypto.randomUUID(),
  dir: "/workspace/project" as const,
  size: 4,
  sha256: "a".repeat(64),
  format: "tar+zstd/1" as const,
});
describe("source archive streamed from workerd R2", () => {
  it("rejects missing and bearer/mixed credentials at the actual Platform boundary", async () => {
    for (const headers of [
      {},
      { Authorization: "Bearer test" },
      { Cookie: "test", Authorization: "Bearer test" },
      { Cookie: "test", Authorization: "" },
    ]) {
      const response = await worker.fetch(
        new Request(
          "https://api.example/v1/control-panel/projects/prj_invalid/source-archive",
          { headers },
        ),
        { ...env, API_HOSTNAME: "api.example" },
      );
      expect(response.status).toBe(401);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
  });
  it("reads exact bytes, handles missing/size mismatch and retains shared objects on cancellation", async () => {
    const r = record();
    const key = `${SOURCE_BACKUP_STORAGE.prefix}${r.id}.tar.zst`;
    const store = new SourceBackupStore(env.DEVELOPMENT_SOURCE_BACKUPS);
    const signal = new AbortController().signal;
    await expect(store.open(r, signal)).rejects.toMatchObject({
      code: "source.unavailable",
    });
    await env.DEVELOPMENT_SOURCE_BACKUPS.put(key, "data", {
      httpMetadata: { contentEncoding: "zstd" },
    });
    try {
      const stream = await store.open(r, signal);
      expect(await new Response(stream).text()).toBe("data");
      await expect(store.open({ ...r, size: 5 }, signal)).rejects.toMatchObject(
        { code: "source.unavailable" },
      );
      const abort = new AbortController();
      const canceled = await store.open(r, abort.signal);
      abort.abort();
      await expect(canceled.getReader().read()).rejects.toMatchObject({
        code: "source.unavailable",
      });
      await (await store.open(r, signal)).cancel();
      expect((await env.DEVELOPMENT_SOURCE_BACKUPS.head(key))?.size).toBe(4);
      await expect(store.open(r, abort.signal)).rejects.toMatchObject({
        code: "source.unavailable",
      });
      await expect(
        store.open({ ...r, format: "invalid" } as never, signal),
      ).rejects.toMatchObject({ code: "source.unavailable" });
    } finally {
      await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
    }
  });
});
