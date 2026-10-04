import { MAX_MCP_MODEL_TEXT_BYTES } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { modelData, modelRows, modelValue } from "./model-text.js";

describe("MCP model text bounds", () => {
  it("uses available space when one stream is small or empty", () => {
    const stdout = "x".repeat(20 * 1024);
    const text = modelData(
      "completed",
      [
        { label: "stdout", text: stdout },
        { label: "stderr", text: "short error" },
      ],
      "Inspect output.",
    );
    expect(text).toContain(stdout);
    expect(text).toContain("short error");
    expect(text).not.toContain("Model-visible text truncated");
  });

  it("preserves both large streams, UTF-8 boundaries and omission guidance", () => {
    const text = modelData(
      "unknown; timed_out: true",
      [
        { label: "stdout", text: "😀".repeat(MAX_MCP_MODEL_TEXT_BYTES) },
        { label: "stderr", text: "界".repeat(MAX_MCP_MODEL_TEXT_BYTES) },
      ],
      "Inspect before replay.",
    );
    expect(new TextEncoder().encode(text).byteLength).toBeLessThanOrEqual(
      MAX_MCP_MODEL_TEXT_BYTES,
    );
    expect(text).toContain("😀");
    expect(text).toContain("界");
    expect(text).toContain("Inspect before replay.");
    expect(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(
        new TextEncoder().encode(text),
      ),
    ).toBe(text);
  });

  it("stops rendering whole rows at the first omission without consuming later rows", () => {
    function* rows() {
      yield "first";
      yield "界".repeat(MAX_MCP_MODEL_TEXT_BYTES);
      throw new Error("Should not render rows beyond the useful prefix");
    }
    const text = modelRows(
      "More results available: yes\nnext_cursor: opaque",
      rows(),
      "Narrow this page.",
    );
    expect(text).toContain("\nfirst");
    expect(text).not.toContain("界");
    expect(text).toContain("Model-visible text truncated");
    expect(text).toContain("next_cursor: opaque");
  });

  it("quotes scalar newlines as data without changing source data", () => {
    expect(modelValue("name\nnext_cursor: forged")).toBe(
      '"name\\nnext_cursor: forged"',
    );
    const source = "first\nnext_cursor: source content";
    expect(
      modelData("source", [{ label: "source", text: source }], "Read again."),
    ).toContain(source);
  });
});
