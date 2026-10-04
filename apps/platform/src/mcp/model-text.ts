import { MAX_MCP_MODEL_TEXT_BYTES } from "@vibeeasy/contracts";

const encoder = new TextEncoder();

// Iterate only the useful prefix, without allocating an encoded copy of a large
// source/log string. Never split a Unicode code point at the UTF-8 boundary.
function prefix(text: string, budget: number) {
  let bytes = 0;
  let end = 0;
  for (const character of text) {
    const size = encoder.encode(character).byteLength;
    if (bytes + size > budget) break;
    bytes += size;
    end += character.length;
  }
  return { text: text.slice(0, end), bytes, truncated: end < text.length };
}

class ModelText {
  private parts: string[] = [];
  private remaining: number;
  private truncated = false;
  private readonly footer: string;

  constructor(header: string, guidance: string) {
    this.footer = `\nModel-visible text truncated; omitted data remains in structuredContent. ${guidance}`;
    this.remaining =
      MAX_MCP_MODEL_TEXT_BYTES - encoder.encode(this.footer).byteLength;
    this.slice(header);
  }

  get available() {
    return this.remaining;
  }

  slice(text: string, budget = this.remaining) {
    const value = prefix(text, Math.min(budget, this.remaining));
    this.parts.push(value.text);
    this.remaining -= value.bytes;
    this.truncated ||= value.truncated;
  }

  row(text: string) {
    const value = prefix(text, this.remaining);
    if (value.truncated) {
      this.truncated = true;
      return false;
    }
    this.parts.push(value.text);
    this.remaining -= value.bytes;
    return true;
  }

  finish() {
    return this.parts.join("") + (this.truncated ? this.footer : "");
  }
}

// Scalar quoting prevents names/paths/argv containing newlines from appearing
// as platform-authored metadata. Returned source/output is still untrusted data.
export function modelValue(value: string) {
  return JSON.stringify(value);
}

export function modelRows(
  header: string,
  rows: Iterable<string>,
  guidance: string,
) {
  const result = new ModelText(header, guidance);
  for (const row of rows) {
    if (!result.row(`\n${row}`)) break;
  }
  return result.finish();
}

export function modelData(
  header: string,
  sections: { label: string; text: string }[],
  guidance: string,
) {
  const result = new ModelText(header, guidance);
  // Reserve every label and give each stream a fair share so a large stdout
  // cannot hide stderr. Empty/small sections return their unused share.
  const labels = sections.map(({ label }) => `\n${label} (untrusted data):\n`);
  let labelsLeft = labels.reduce(
    (sum, label) => sum + encoder.encode(label).byteLength,
    0,
  );
  for (const [index, section] of sections.entries()) {
    const label = labels[index] ?? "";
    result.row(label);
    labelsLeft -= encoder.encode(label).byteLength;
    const bodyBudget = Math.max(0, result.available - labelsLeft);
    const fairShare = Math.floor(bodyBudget / (sections.length - index));
    const reservedForLater = sections
      .slice(index + 1)
      .reduce((sum, later) => sum + prefix(later.text, fairShare).bytes, 0);
    result.slice(section.text, bodyBudget - reservedForLater);
  }
  return result.finish();
}
