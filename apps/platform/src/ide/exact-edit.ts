/**
 * Pure exact-edit algorithm for VibeEasy source text modification.
 *
 * This module has ZERO dependencies on Cloudflare, databases, authorization,
 * Zod, VibeEasyError, or filesystem/runtime APIs.
 *
 * Invariants:
 * - Literal non-overlapping substring matching using indexOf.
 * - Splicing via string slicing (no regex or JavaScript `$` replacement-string interpretation).
 * - Zero fuzzy matching, zero whitespace/indentation normalization, zero Unicode NFC/NFD transformation.
 * - Non-empty oldText required.
 * - Rejects non-well-formed Unicode (lone surrogates).
 */

export type ExactEditPlan =
  | { kind: "replace"; content: string; replacements: number }
  | { kind: "unchanged" }
  | { kind: "not_found" }
  | { kind: "ambiguous"; matchCount: number };

export function planExactEdit(
  current: string,
  oldText: string,
  newText: string,
  replaceAll: boolean,
): ExactEditPlan {
  if (oldText.length === 0) {
    throw new Error("oldText must not be empty");
  }

  // Reject malformed JS strings containing lone surrogates
  if (!oldText.isWellFormed() || !newText.isWellFormed()) {
    throw new Error("oldText and newText must be well-formed Unicode strings");
  }

  // Collect non-overlapping match positions
  const positions: number[] = [];
  let from = 0;
  while (from <= current.length - oldText.length) {
    const index = current.indexOf(oldText, from);
    if (index === -1) {
      break;
    }
    positions.push(index);
    from = index + oldText.length;
  }

  if (positions.length === 0) {
    return { kind: "not_found" };
  }

  if (!replaceAll && positions.length > 1) {
    return {
      kind: "ambiguous",
      matchCount: positions.length,
    };
  }

  if (oldText === newText) {
    return { kind: "unchanged" };
  }

  const matches = replaceAll ? positions : positions.slice(0, 1);
  const parts: string[] = [];
  let cursor = 0;
  for (const index of matches) {
    parts.push(current.slice(cursor, index));
    parts.push(newText);
    cursor = index + oldText.length;
  }
  parts.push(current.slice(cursor));

  return {
    kind: "replace",
    content: parts.join(""),
    replacements: matches.length,
  };
}
