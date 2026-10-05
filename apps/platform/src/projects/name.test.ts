import { describe, expect, it } from "vitest";
import { normalizeProjectName } from "./name.js";

describe("Project naming", () => {
  it.each([
    ["Calculateur Finances Québec", "calculateur-finances-quebec"],
    ["Déjà Vu", "deja-vu"],
    ["Québec — finances!", "quebec-finances"],
    ["fooBar", "foobar"],
    ["FOOBAR", "foobar"],
    ["Привет мир", "privet-mir"],
  ])("transliterates %s to %s", (name, slug) => {
    expect(normalizeProjectName(name)).toEqual({ name, slug });
  });

  it("trims and NFC-normalizes the persisted name", () => {
    expect(normalizeProjectName("  De\u0301ja\u0300 Vu  ")).toEqual({
      name: "Déjà Vu",
      slug: "deja-vu",
    });
  });

  it.each(["", "  ", "a", "é!", "!!!", "😀😀", "x".repeat(81)])(
    "rejects invalid display names or empty/short slugs: %s",
    (name) => {
      expect(() => normalizeProjectName(name)).toThrowError(
        expect.objectContaining({ code: "request.validation_failed" }),
      );
    },
  );
});
