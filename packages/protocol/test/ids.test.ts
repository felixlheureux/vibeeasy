import { describe, expect, it } from "vitest";
import { decodeId, encodeId, newId, newUuidV7, parseId } from "../src/ids.js";

describe("public resource IDs", () => {
  it("round-trips UUIDv7 using the same Crockford encoding as Go", () => {
    for (let index = 0; index < 100; index++) {
      const uuid = newUuidV7();
      expect(decodeId(encodeId(uuid))).toBe(uuid);
      expect(parseId("app", `app_${encodeId(uuid)}`)).toBe(uuid);
    }
  });

  it("rejects wrong prefixes, overflow, and malformed IDs", () => {
    const app = newId("app");
    expect(() => parseId("deployment", app)).toThrow();
    expect(() => decodeId("z".repeat(26))).toThrow();
    expect(() => decodeId("bad")).toThrow();
  });
});
