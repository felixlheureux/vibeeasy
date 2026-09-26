import { describe, expect, it } from "vitest";
import {
  decodeId,
  encodeId,
  formatProjectId,
  newId,
  newUuidV7,
  parseId,
  parseProjectId,
} from "../src/ids.js";

describe("public resource IDs", () => {
  it("round-trips UUIDv7 using the same Crockford encoding as Go", () => {
    for (let index = 0; index < 100; index++) {
      const uuid = newUuidV7();
      expect(decodeId(encodeId(uuid))).toBe(uuid);
      expect(parseId("project", `prj_${encodeId(uuid)}`)).toBe(uuid);
      expect(parseProjectId(formatProjectId(uuid))).toBe(uuid);
    }
  });

  it("rejects Crockford aliases and case changes in public IDs", () => {
    const uuid = "018f0000-0000-7000-8000-000000000001";
    const canonical = `prj_${encodeId(uuid)}`;
    expect(canonical).toContain("0");
    expect(canonical).toContain("1");
    expect(parseId("project", canonical)).toBe(uuid);

    for (const alias of [
      canonical.replace("0", "o"),
      canonical.replace("1", "i"),
      canonical.replace("1", "l"),
      canonical.toUpperCase().replace("PRJ_", "prj_"),
    ]) {
      expect(decodeId(alias.slice(4))).toBe(uuid);
      expect(() => parseId("project", alias)).toThrow(
        "Resource ID must use canonical encoding",
      );
    }
  });

  it("rejects wrong prefixes, overflow, and malformed IDs", () => {
    const project = newId("project");
    expect(() => parseId("deployment", project)).toThrow();
    expect(() => decodeId("z".repeat(26))).toThrow();
    expect(() => decodeId("bad")).toThrow();
    expect(() => parseId("project", `prj_${"z".repeat(26)}`)).toThrow();
    expect(() => parseId("project", "prj_bad")).toThrow();
    expect(() => parseId("project", `prj_${"!".repeat(26)}`)).toThrow();
    expect(() => parseId("project", `app_${encodeId(newUuidV7())}`)).toThrow();
  });
});
