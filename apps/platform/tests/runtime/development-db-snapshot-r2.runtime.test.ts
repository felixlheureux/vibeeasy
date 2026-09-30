import { env } from "cloudflare:test";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  R2DevelopmentDbSnapshotStore,
  sameObject,
} from "../../src/development-db-snapshots/r2-store.js";

const sql = new TextEncoder().encode("CREATE TABLE notes (body TEXT);\n");
const expected = {
  sizeBytes: sql.length,
  sha256: createHash("sha256").update(sql).digest("hex"),
  formatVersion: 1,
};
function stream(data = sql) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  });
}

describe("private development DB snapshot R2 binding", () => {
  it("stores a streamed SHA-256 checked object once and reads it back", async () => {
    const store = new R2DevelopmentDbSnapshotStore(
      env.DEVELOPMENT_DB_SNAPSHOTS,
    );
    const key = `development-db/v1/${crypto.randomUUID()}/${expected.sha256}.sql`;
    await store.putIfAbsent(key, stream(), expected, sql.length, 10_000);
    expect(sameObject(await store.head(key), expected)).toBe(true);
    await store.putIfAbsent(key, stream(), expected, sql.length, 10_000);
    const read = await store.get(key);
    expect(read?.object).toEqual(expected);
    expect(
      new Uint8Array(await new Response(read?.stream).arrayBuffer()),
    ).toEqual(sql);
  });

  it("rejects wrong bytes and overlong streams before they become durable", async () => {
    const store = new R2DevelopmentDbSnapshotStore(
      env.DEVELOPMENT_DB_SNAPSHOTS,
    );
    const key = `development-db/v1/${crypto.randomUUID()}/${expected.sha256}.sql`;
    const wrong = new Uint8Array(sql);
    wrong[0] ^= 1;
    await expect(
      store.putIfAbsent(key, stream(wrong), expected, sql.length, 10_000),
    ).rejects.toThrow();
    expect(await store.head(key)).toBeNull();
    await expect(
      store.putIfAbsent(key, stream(sql), expected, sql.length - 1, 10_000),
    ).rejects.toThrow();
    expect(await store.head(key)).toBeNull();
  });
});
