import { describe, expect, it } from "vitest";
import { normalizeSymbols } from "../../semantic/outline.mts";

const uri = "file:///workspace/project/src/a.ts";
const range = {
  start: { line: 0, character: 0 },
  end: { line: 0, character: 1 },
};
const symbol = (name: string, children?: unknown[]) => ({
  name,
  kind: 1,
  range,
  children,
});
const limits = {
  maxSymbols: 2,
  maxNameLength: 200,
  maxDepth: 2,
  maxTextBytes: 8,
  kinds: ["file"],
};

describe("semantic outline normalization", () => {
  it("stops at count, depth, and UTF-8 text budgets with truthful truncation", () => {
    expect(
      normalizeSymbols(
        [symbol("a"), symbol("b"), symbol("c")],
        "src/a.ts",
        uri,
        limits,
      ),
    ).toMatchObject({
      symbols: [{ name: "a" }, { name: "b" }],
      truncated: true,
    });
    expect(
      normalizeSymbols(
        [symbol("a", [symbol("b", [symbol("c")])])],
        "src/a.ts",
        uri,
        limits,
      ),
    ).toMatchObject({
      symbols: [{ name: "a" }, { name: "b" }],
      truncated: true,
    });
    expect(
      normalizeSymbols(
        [symbol("ééé"), symbol("more")],
        "src/a.ts",
        uri,
        limits,
      ),
    ).toMatchObject({ symbols: [{ name: "ééé" }], truncated: true });
    expect(
      normalizeSymbols([symbol("a"), symbol("b")], "src/a.ts", uri, limits)
        .truncated,
    ).toBe(false);
  });

  it("omits provider ranges that cannot become safe one-based positions", () => {
    expect(
      normalizeSymbols(
        [
          {
            ...symbol("bad"),
            range: {
              start: { line: Number.MAX_SAFE_INTEGER, character: 0 },
              end: range.end,
            },
          },
          symbol("good"),
        ],
        "src/a.ts",
        uri,
        limits,
      ),
    ).toMatchObject({ symbols: [{ name: "good" }] });
  });

  it("rejects a malformed document-symbol response instead of claiming an empty outline", () => {
    expect(() =>
      normalizeSymbols({ name: "not an array" }, "src/a.ts", uri, limits),
    ).toThrow("invalid_semantic_symbol");
  });
});
