import { describe, expect, it } from "vitest";
import { planExactEdit } from "./exact-edit.js";

describe("planExactEdit pure algorithm", () => {
  it("replaces single simple occurrence ('foo' -> 'bar')", () => {
    const plan = planExactEdit("hello foo world", "foo", "bar", false);
    expect(plan).toEqual({
      kind: "replace",
      content: "hello bar world",
      replacements: 1,
    });
  });

  it("replaces multi-line exact block", () => {
    const current = "function test() {\n  const x = 1;\n  return x;\n}\n";
    const oldText = "  const x = 1;\n  return x;";
    const newText = "  const x = 2;\n  const y = 3;\n  return x + y;";

    const plan = planExactEdit(current, oldText, newText, false);
    expect(plan).toEqual({
      kind: "replace",
      content:
        "function test() {\n  const x = 2;\n  const y = 3;\n  return x + y;\n}\n",
      replacements: 1,
    });
  });

  it("deletes text when new_text is empty string", () => {
    const current = "line1\nREMOVE_ME\nline2\n";
    const plan = planExactEdit(current, "REMOVE_ME\n", "", false);
    expect(plan).toEqual({
      kind: "replace",
      content: "line1\nline2\n",
      replacements: 1,
    });
  });

  it("returns ambiguous when multiple matches exist and replaceAll is false", () => {
    const current = "const a = 1;\nconst a = 1;\n";
    const plan = planExactEdit(current, "const a = 1;", "const a = 2;", false);
    expect(plan).toEqual({
      kind: "ambiguous",
      matchCount: 2,
    });
  });

  it("replaces all non-overlapping occurrences when replaceAll is true", () => {
    const current = "item, item, item";
    const plan = planExactEdit(current, "item", "element", true);
    expect(plan).toEqual({
      kind: "replace",
      content: "element, element, element",
      replacements: 3,
    });
  });

  // biome-ignore lint/suspicious/noTemplateCurlyInString: intentionally testing literal template placeholder in source
  it("preserves literal $* and escape characters in replacement without substitution ($&, $', $`, ${value}, \\)", () => {
    const current = "const placeholder = 'VALUE';";
    // biome-ignore lint/suspicious/noTemplateCurlyInString: intentionally testing literal template placeholder in source
    const replacement = "$& and $' and $` and ${value} and \\n and \\\\";
    const plan = planExactEdit(current, "'VALUE'", replacement, false);
    expect(plan).toEqual({
      kind: "replace",
      content: `const placeholder = ${replacement};`,
      replacements: 1,
    });
  });

  it("allows newText to contain oldText (anchor insertion)", () => {
    const current = "function hello() {\n}\n";
    const oldText = "function hello() {\n";
    const newText = "function hello() {\n  console.log('hi');\n";
    const plan = planExactEdit(current, oldText, newText, false);
    expect(plan).toEqual({
      kind: "replace",
      content: "function hello() {\n  console.log('hi');\n}\n",
      replacements: 1,
    });
  });

  it("returns unchanged when oldText === newText and target exists", () => {
    const current = "const a = 1;\n";
    const plan = planExactEdit(current, "const a = 1;", "const a = 1;", false);
    expect(plan).toEqual({ kind: "unchanged" });
  });

  it("returns not_found when oldText is absent, even if oldText === newText", () => {
    const current = "const a = 1;\n";
    const plan = planExactEdit(
      current,
      "const missing = 2;",
      "const missing = 2;",
      false,
    );
    expect(plan).toEqual({ kind: "not_found" });
  });

  it("scans strictly non-overlapping matches ('aaa' with 'aa' has 1 match, not 2)", () => {
    const current = "aaa";
    const plan = planExactEdit(current, "aa", "b", true);
    // Index 0 matches "aa", next scan begins at index 2 (which is "a"), so 1 match total
    expect(plan).toEqual({
      kind: "replace",
      content: "ba",
      replacements: 1,
    });
  });

  it("does not normalize Unicode (NFC vs NFD are treated as distinct)", () => {
    const nfcContent = "caf\u00e9"; // 'é' as single codepoint
    const nfdSearch = "caf" + "e\u0301"; // 'e' + combining acute accent

    // Searching NFD in NFC content must return not_found
    const planNfd = planExactEdit(nfcContent, nfdSearch, "coffee", false);
    expect(planNfd).toEqual({ kind: "not_found" });

    // Searching exact NFC matches
    const planNfc = planExactEdit(nfcContent, "caf\u00e9", "coffee", false);
    expect(planNfc).toEqual({
      kind: "replace",
      content: "coffee",
      replacements: 1,
    });
  });

  it("handles emojis and valid surrogate pairs correctly", () => {
    const current = "const rocket = '🚀';";
    const plan = planExactEdit(current, "🚀", "🛸", false);
    expect(plan).toEqual({
      kind: "replace",
      content: "const rocket = '🛸';",
      replacements: 1,
    });
  });

  it("rejects lone surrogate strings (malformed Unicode)", () => {
    const loneSurrogate = "\uD800"; // High surrogate without low surrogate
    expect(() => planExactEdit("hello", loneSurrogate, "world", false)).toThrow(
      "must be well-formed Unicode strings",
    );
    expect(() => planExactEdit("hello", "hello", loneSurrogate, false)).toThrow(
      "must be well-formed Unicode strings",
    );
  });

  it("preserves CRLF line endings", () => {
    const current = "line1\r\nline2\r\nline3\r\n";
    const plan = planExactEdit(current, "line2", "line2_mod", false);
    expect(plan).toEqual({
      kind: "replace",
      content: "line1\r\nline2_mod\r\nline3\r\n",
      replacements: 1,
    });
  });

  it("preserves missing trailing newline", () => {
    const current = "line1\nline2";
    const plan = planExactEdit(current, "line2", "line2_mod", false);
    expect(plan).toEqual({
      kind: "replace",
      content: "line1\nline2_mod",
      replacements: 1,
    });
  });

  it("throws when oldText is empty", () => {
    expect(() => planExactEdit("hello", "", "world", false)).toThrow(
      "oldText must not be empty",
    );
  });

  it("returns not_found on empty current text", () => {
    const plan = planExactEdit("", "foo", "bar", false);
    expect(plan).toEqual({ kind: "not_found" });
  });
});
