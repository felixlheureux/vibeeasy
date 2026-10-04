import { describe, expect, it } from "vitest";
import { SourceBackupRecordSchema } from "./record.js";

describe("internal source backup integrity record", () => {
  const record = {
    id: crypto.randomUUID(),
    dir: "/workspace/project",
    size: 1,
    sha256: "a".repeat(64),
    format: "tar+zstd/1",
  };
  it("rejects malformed or extended provider records", () => {
    expect(SourceBackupRecordSchema.parse(record)).toEqual(record);
    for (const changed of [
      { id: "invalid" },
      { dir: "/workspace/project/../other" },
      { dir: "/workspace/project/" },
      { size: 0 },
      { size: -1 },
      { size: 1.5 },
      { size: Number.MAX_SAFE_INTEGER + 1 },
      { sha256: "A".repeat(64) },
      { sha256: "a".repeat(63) },
      { format: "tar/1" },
      { key: "provider-key" },
    ])
      expect(
        SourceBackupRecordSchema.safeParse({ ...record, ...changed }).success,
      ).toBe(false);
  });
});
