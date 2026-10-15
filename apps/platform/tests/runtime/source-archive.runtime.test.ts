import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/index.js";
import { Telemetry } from "../../src/observability.js";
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
  it("captures a late native-workerd stream failure after real R2 bytes and releases only the owned object", async () => {
    const r = record(),
      key = `${SOURCE_BACKUP_STORAGE.prefix}${r.id}.tar.zst`;
    const records: Record<string, unknown>[] = [],
      pending: Promise<unknown>[] = [];
    const emit = (record: Record<string, unknown>) => {
      records.push(record);
    };
    const telemetry = new Telemetry(
      {
        service: "platform",
        environment: "test",
        release: "462-fixture",
        trace_id: crypto.randomUUID(),
      },
      {},
      { log: emit, warn: emit, error: emit },
    );
    await env.DEVELOPMENT_SOURCE_BACKUPS.put(key, "data");
    let upstream: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      let reads = 0;
      const store = new SourceBackupStore(
        {
          get: async (selected: string) => {
            const object = await env.DEVELOPMENT_SOURCE_BACKUPS.get(selected);
            if (!object) return null;
            upstream = object.body.getReader();
            return {
              size: object.size,
              body: new ReadableStream<Uint8Array>(
                {
                  async pull(controller) {
                    if (reads++ === 0) {
                      const first = await upstream?.read();
                      if (!first?.value)
                        throw new Error("Missing owned R2 bytes");
                      controller.enqueue(first.value.subarray(0, 2));
                    } else
                      controller.error(
                        new Error(
                          `distinct workerd archive provider read failed ${key} password=private-runtime-password`,
                        ),
                      );
                  },
                },
                { highWaterMark: 0 },
              ),
            };
          },
        } as unknown as R2Bucket,
        {
          captureFailure: (cause) => telemetry.capture(cause),
          retain: (work) => {
            pending.push(work);
          },
        },
      );
      const response = new Response(
        await store.open(r, new AbortController().signal),
      );
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Missing source body");
      expect((await reader.read()).value?.byteLength).toBe(2);
      await expect(reader.read()).rejects.toMatchObject({
        code: "source.unavailable",
      });
      await Promise.all(pending);
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ phase: "source.archive_read" });
      const graph = JSON.stringify(records[0]?.["exception.evidence"]);
      expect(graph).toContain("distinct workerd archive provider read failed");
      expect(graph).not.toMatch(new RegExp(`${r.id}|private-runtime-password`));
      expect((await env.DEVELOPMENT_SOURCE_BACKUPS.head(key))?.size).toBe(4);
    } finally {
      await upstream?.cancel();
      upstream?.releaseLock();
      await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
    }
  });
});
