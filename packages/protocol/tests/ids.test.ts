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

  it("rejects Crockford aliases and case changes in public IDs", () => {
    const uuid = "018f0000-0000-7000-8000-000000000001";
    const canonical = `app_${encodeId(uuid)}`;
    expect(canonical).toContain("0");
    expect(canonical).toContain("1");
    expect(parseId("app", canonical)).toBe(uuid);

    for (const alias of [
      canonical.replace("0", "o"),
      canonical.replace("1", "i"),
      canonical.replace("1", "l"),
      canonical.toUpperCase().replace("APP_", "app_"),
    ]) {
      expect(decodeId(alias.slice(4))).toBe(uuid);
      expect(() => parseId("app", alias)).toThrow(
        "Resource ID must use canonical encoding",
      );
    }
  });

  it("rejects wrong prefixes, overflow, and malformed IDs", () => {
    const app = newId("app");
    expect(() => parseId("deployment", app)).toThrow();
    expect(() => decodeId("z".repeat(26))).toThrow();
    expect(() => decodeId("bad")).toThrow();
    expect(() => parseId("app", `app_${"z".repeat(26)}`)).toThrow();
    expect(() => parseId("app", "app_bad")).toThrow();
    expect(() => parseId("app", `app_${"!".repeat(26)}`)).toThrow();
  });
});
