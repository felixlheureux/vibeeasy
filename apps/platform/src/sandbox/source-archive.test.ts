import { describe, expect, it, vi } from "vitest";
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
  it("normalizes upstream stream failures without provider details", async () => {
    const f = fixture([], true);
    await expect(
      new Response(
        await f.store.open(record, new AbortController().signal),
      ).text(),
    ).rejects.toMatchObject({
      code: "source.unavailable",
      cause: { message: "source_archive_transfer_failed" },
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
