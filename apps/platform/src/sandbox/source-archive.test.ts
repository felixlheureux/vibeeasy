import { newId } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { Telemetry } from "../observability.js";
import { SourceBackupStore } from "./source-backup-store.js";

const record = {
  id: crypto.randomUUID(),
  dir: "/workspace/project" as const,
  size: 4,
  sha256: "a".repeat(64),
  format: "tar+zstd/1" as const,
};
function fixture(chunks: string[], fail = false) {
  const cancel = vi.fn();
  const pull = vi.fn(
    (controller: ReadableStreamDefaultController<Uint8Array>) => {
      if (fail) {
        controller.error(new Error("private provider error"));
        return;
      }
      const next = chunks.shift();
      if (next === undefined) controller.close();
      else controller.enqueue(new TextEncoder().encode(next));
    },
  );
  const body = new ReadableStream<Uint8Array>(
    { pull, cancel },
    { highWaterMark: 0 },
  );
  const get = vi.fn(async () => ({ size: 4, body }));
  const store = new SourceBackupStore({ get } as unknown as R2Bucket);
  return { store, cancel, pull, get, body };
}
describe("bounded source archive transport", () => {
  it("does not consume bytes before downstream demand and cancels its reader", async () => {
    const f = fixture(["da", "ta"]);
    const stream = await f.store.open(record, new AbortController().signal);
    expect(f.pull).not.toHaveBeenCalled();
    const reader = stream.getReader();
    expect((await reader.read()).value).toEqual(new TextEncoder().encode("da"));
    expect(f.pull).toHaveBeenCalledOnce();
    await reader.cancel();
    expect(f.cancel).toHaveBeenCalledOnce();
    expect(f.body.locked).toBe(false);
  });
  it("bounds actual bytes even when object metadata claims the recorded size", async () => {
    for (const chunks of [["too long"], ["da"]]) {
      const f = fixture(chunks);
      const stream = await f.store.open(record, new AbortController().signal);
      await expect(new Response(stream).text()).rejects.toMatchObject({
        code: "source.unavailable",
      });
      expect(f.body.locked).toBe(false);
    }
  });
  it("retains selected upstream stream failure evidence", async () => {
    const f = fixture([], true);
    await expect(
      new Response(
        await f.store.open(record, new AbortController().signal),
      ).text(),
    ).rejects.toMatchObject({
      code: "source.unavailable",
      cause: { message: "private provider error" },
    });
    expect(f.body.locked).toBe(false);
  });
  it("settles abort while R2 acquisition or downstream read is pending", async () => {
    const f = fixture(["data"]);
    const abort = new AbortController();
    f.get.mockImplementationOnce(async () => {
      abort.abort();
      return { size: 4, body: f.body };
    });
    await expect(f.store.open(record, abort.signal)).rejects.toMatchObject({
      code: "source.unavailable",
    });
    expect(f.pull).not.toHaveBeenCalled();
    expect(f.cancel).toHaveBeenCalledOnce();
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      { cancel },
      { highWaterMark: 0 },
    );
    const store = new SourceBackupStore({
      get: async () => ({ size: 4, body }),
    } as unknown as R2Bucket);
    const active = new AbortController();
    const stream = await store.open(record, active.signal);
    const read = stream.getReader().read();
    active.abort();
    await expect(read).rejects.toMatchObject({ code: "source.unavailable" });
    expect(cancel).toHaveBeenCalledOnce();
  });
});

function observation() {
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
      request_id: newId("request"),
    },
    { operation_id: crypto.randomUUID() },
    { log: emit, warn: emit, error: emit },
  );
  return {
    records,
    pending,
    observer: {
      captureFailure: (cause: unknown) => telemetry.capture(cause),
      retain: (work: Promise<unknown>) => {
        pending.push(work);
      },
    },
  };
}
it("captures the original late read once before cleanup, redacting exact archive identity and preserving native code", async () => {
  const o = observation();
  let reads = 0;
  const cause = Object.assign(
    new Error(
      `distinct R2 stream disconnected development-source/v1/${record.id}.tar.zst /workspace/project password=private-stream-password`,
      { cause: new Error("underlying provider socket reset") },
    ),
    { code: "EPIPE" },
  );
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (reads++ === 0) controller.enqueue(new TextEncoder().encode("da"));
        else controller.error(cause);
      },
    },
    { highWaterMark: 0 },
  );
  const get = vi.fn(async () => ({ size: 4, body }));
  const source = await new SourceBackupStore(
    { get } as unknown as R2Bucket,
    o.observer,
  ).open(record, new AbortController().signal);
  expect(reads).toBe(0);
  const reader = source.getReader();
  expect((await reader.read()).value?.byteLength).toBe(2);
  await expect(reader.read()).rejects.toMatchObject({
    code: "source.unavailable",
  });
  await Promise.all(o.pending);
  expect(body.locked).toBe(false);
  expect(get).toHaveBeenCalledOnce();
  expect(o.records).toHaveLength(1);
  expect(o.records[0]).toMatchObject({ phase: "source.archive_read" });
  const graph = JSON.stringify(o.records[0]?.["exception.evidence"]);
  expect(graph).toContain("distinct R2 stream disconnected");
  expect(graph).toContain("underlying provider socket reset");
  expect(graph).toContain("EPIPE");
  expect(graph).not.toMatch(
    new RegExp(`${record.id}|/workspace/project|private-stream-password`),
  );
});
it("captures primary immediately and links an independent cancel rejection without replacing it", async () => {
  const o = observation();
  const cancellation = Promise.withResolvers<void>();
  const cancel = vi.fn(() => cancellation.promise);
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        controller.enqueue(new Uint8Array(5));
      },
      cancel,
    },
    { highWaterMark: 0 },
  );
  const source = await new SourceBackupStore(
    { get: async () => ({ size: 4, body }) } as unknown as R2Bucket,
    o.observer,
  ).open(record, new AbortController().signal);
  await expect(source.getReader().read()).rejects.toMatchObject({
    cause: { message: "source_archive_size_exceeded" },
  });
  expect(o.records).toHaveLength(1); // Primary is available while cleanup is still pending.
  cancellation.reject(
    new Error(
      "distinct provider cancellation rejected password=private-cleanup",
    ),
  );
  await Promise.all(o.pending);
  expect(body.locked).toBe(false);
  expect(cancel).toHaveBeenCalledOnce();
  expect(o.records).toHaveLength(2);
  expect(o.records[1]).toMatchObject({
    phase: "source.archive_cleanup",
    origin_error_id: o.records[0]?.error_id,
  });
  expect(JSON.stringify(o.records[1]?.["exception.evidence"])).toContain(
    "distinct provider cancellation rejected",
  );
  expect(JSON.stringify(o.records)).not.toContain("private-cleanup");
});
it.each(["abort_first", "read_first"] as const)(
  "settles %s stream race once, with quiet normal cancellation",
  async (mode) => {
    const o = observation();
    const signal = new AbortController();
    let upstream!: ReadableStreamDefaultController<Uint8Array>;
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      {
        start(controller) {
          upstream = controller;
        },
        cancel,
      },
      { highWaterMark: 0 },
    );
    const source = await new SourceBackupStore(
      { get: async () => ({ size: 4, body }) } as unknown as R2Bucket,
      o.observer,
    ).open(record, signal.signal);
    const reading = source.getReader().read();
    if (mode === "abort_first") {
      signal.abort();
      upstream.error(new Error("late upstream failure"));
      await expect(reading).rejects.toMatchObject({
        cause: { message: "source_archive_cancelled" },
      });
    } else {
      upstream.error(new Error("distinct winning provider failure"));
      await expect(reading).rejects.toMatchObject({
        code: "source.unavailable",
      });
      signal.abort();
    }
    await Promise.all(o.pending);
    expect(body.locked).toBe(false);
    expect(o.records).toHaveLength(mode === "abort_first" ? 0 : 1);
    expect(cancel).toHaveBeenCalledTimes(mode === "abort_first" ? 1 : 0);
  },
);
it("streams a large exact archive on demand without diagnostic copies or additional reads", async () => {
  const o = observation();
  const chunk = new Uint8Array(4096);
  let pulls = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (pulls++ < 256) controller.enqueue(chunk);
        else controller.close();
      },
    },
    { highWaterMark: 0 },
  );
  const get = vi.fn(async () => ({ size: 256 * chunk.byteLength, body }));
  const source = await new SourceBackupStore(
    { get } as unknown as R2Bucket,
    o.observer,
  ).open(
    { ...record, size: 256 * chunk.byteLength },
    new AbortController().signal,
  );
  expect(pulls).toBe(0);
  const reader = source.getReader();
  let size = 0;
  for (;;) {
    const result = await reader.read();
    if (result.done) break;
    size += result.value.byteLength;
    expect(pulls).toBe(size / chunk.byteLength);
  }
  expect(size).toBe(1048576);
  expect(get).toHaveBeenCalledOnce();
  expect(body.locked).toBe(false);
  expect(o.records).toHaveLength(0);
});

it("preserves actual read, cancellation and release fault reasons through the owned stream boundary", async () => {
  const o = observation();
  const primary = new Error("distinct provider reader failed");
  const reader = {
    read: vi.fn(async () => {
      throw primary;
    }),
    cancel: vi.fn(async () => {
      throw new Error("distinct provider reader cancel failed");
    }),
    releaseLock: vi.fn(() => {
      throw new Error("distinct provider reader release failed");
    }),
  };
  const store = new SourceBackupStore(
    {
      get: async () => ({ size: 4, body: { getReader: () => reader } }),
    } as unknown as R2Bucket,
    o.observer,
  );
  const stream = await store.open(record, new AbortController().signal);
  await expect(stream.getReader().read()).rejects.toMatchObject({
    cause: { message: "distinct provider reader failed" },
  });
  await Promise.all(o.pending);
  expect(reader.read).toHaveBeenCalledOnce();
  expect(reader.cancel).toHaveBeenCalledOnce();
  expect(reader.releaseLock).toHaveBeenCalledOnce();
  expect(o.records).toHaveLength(3);
  expect(o.records[0]).toMatchObject({ phase: "source.archive_read" });
  for (const record of o.records.slice(1))
    expect(record).toMatchObject({
      phase: "source.archive_cleanup",
      origin_error_id: o.records[0]?.error_id,
    });
  expect(JSON.stringify(o.records[1]?.["exception.evidence"])).toContain(
    "distinct provider reader cancel failed",
  );
  expect(JSON.stringify(o.records[2]?.["exception.evidence"])).toContain(
    "distinct provider reader release failed",
  );
});

it.each(["object", "missing"] as const)(
  "keeps aborted %s acquisition quiet and does not read bytes",
  async (kind) => {
    const o = observation(),
      abort = new AbortController();
    const pull = vi.fn(),
      cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      { pull, cancel },
      { highWaterMark: 0 },
    );
    const get = vi.fn(async () => {
      abort.abort();
      return kind === "missing" ? null : { size: 4, body };
    });
    const store = new SourceBackupStore(
      { get } as unknown as R2Bucket,
      o.observer,
    );
    await expect(store.open(record, abort.signal)).rejects.toMatchObject({
      code: "source.unavailable",
      cause: { message: "source_archive_cancelled" },
    });
    expect(get).toHaveBeenCalledOnce();
    expect(pull).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(kind === "object" ? 1 : 0);
    expect(o.records).toHaveLength(0);
  },
);
