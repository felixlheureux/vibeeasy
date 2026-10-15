import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkTaskContracts,
  type TaskDocument,
} from "../scripts/task-contract.ts";

const template = readFileSync(
  new URL("../tasks/TEMPLATE.md", import.meta.url),
  "utf8",
);

function task(): TaskDocument {
  const values: Record<string, string> = {
    TASK_ID: "9001",
    TASK_OUTCOME: "Keep a completed failed command inspectable",
    TASK_SLUG: "inspect-command",
    TASK_PRIORITY: "P1",
    TASK_DEPENDENCY_LINKS_OR_NONE: "none",
  };
  return {
    path: "tasks/9001-inspect-command.md",
    text: template.replace(
      /\{\{(TASK_[A-Z0-9_]+)\}\}/g,
      (_, key: string) =>
        values[key] ??
        "The existing command owner preserves output and releases settled work.",
    ),
  };
}

function changed(before: string, after: string): TaskDocument {
  const doc = task();
  expect(doc.text).toContain(before);
  return { ...doc, text: doc.text.replace(before, after) };
}

describe("executable task contract", () => {
  it("accepts a filled template and leaves historical records/template untouched", () => {
    expect(
      checkTaskContracts([
        task(),
        { path: "tasks/TEMPLATE.md", text: template },
        { path: "tasks/428-old.md", text: "# Historical evidence\n" },
        { path: "tasks/428-pre415.md", text: "Preserved old record\n" },
      ]),
    ).toEqual([]);
  });

  it("accepts explicit blocked questions, but rejects them as ready or complete", () => {
    const doc = changed(
      "**Open questions:** none",
      "**Open questions:** Which target is authorized?",
    );
    expect(checkTaskContracts([doc])).toContain(
      `${doc.path}: unresolved questions require blocked or suspended status`,
    );
    doc.text = doc.text.replace("**Status:** planned", "**Status:** blocked");
    expect(checkTaskContracts([doc])).toEqual([]);
    doc.text = doc.text.replace("**Status:** blocked", "**Status:** complete");
    expect(checkTaskContracts([doc])).toContain(
      `${doc.path}: unresolved questions require blocked or suspended status`,
    );
  });

  it("requires all criteria checked before completion", () => {
    const doc = changed("**Status:** planned", "**Status:** complete");
    expect(checkTaskContracts([doc])).toContain(
      `${doc.path}: complete task has unchecked acceptance criteria`,
    );
    doc.text = doc.text.replaceAll("- [ ] AC", "- [x] AC");
    expect(checkTaskContracts([doc])).toEqual([]);
  });

  it.each([
    [
      "**Kind:** implementation",
      "**Kind:**",
      "expected one nonempty Kind field",
    ],
    ["**Status:** planned", "**Status:** done-ish", "invalid task Status"],
    ["**Priority:** P1", "**Priority:** TBD", "Priority must be P<number>"],
    [
      "**Task contract:** 2",
      "**Task contract:** 3",
      "unsupported Task contract",
    ],
    ["# Task 9001 —", "# Task 9002 —", "Task heading must match filename ID"],
    ["## Goal", "## Missing goal", "missing section: Goal"],
    ["## Scope\n", "## Scope\n## Other\n", "empty section: Scope"],
    [
      "**Status:** planned",
      "**Status:** planned\n**Status:** complete",
      "expected one nonempty Status field",
    ],
  ])("rejects invalid metadata/structure: %s", (before, after, expected) => {
    expect(checkTaskContracts([changed(before, after)]).join("\n")).toContain(
      expected,
    );
  });

  it("rejects placeholders and malformed/duplicate acceptance identifiers", () => {
    expect(
      checkTaskContracts([
        changed("## Goal\n", "## Goal\n{{TASK_UNRESOLVED}}\n"),
      ]).join("\n"),
    ).toContain("unresolved template placeholder");
    expect(checkTaskContracts([changed("AC2:", "AC1:")]).join("\n")).toContain(
      "duplicate AC identifier",
    );
    expect(
      checkTaskContracts([changed("AC2:", "Missing:")]).join("\n"),
    ).toContain("every acceptance checkbox needs an AC identifier");
    const doc = task();
    doc.text = doc.text.replace(/AC1: .+/, "AC1: TBD");
    expect(checkTaskContracts([doc]).join("\n")).toContain(
      "unresolved acceptance outcome",
    );
  });

  it("rejects excess criteria and milestones", () => {
    const doc = task();
    doc.text = doc.text.replace(
      "## Implementation plan",
      `${Array.from(
        { length: 6 },
        (_, index) => `- [ ] AC${index + 4}: A distinct outcome.`,
      ).join("\n")}\n\n## Implementation plan`,
    );
    doc.text +=
      "\n### Milestone 3 — Third\n\nProof.\n### Milestone 4 — Fourth\n\nProof.\n";
    const errors = checkTaskContracts([doc]).join("\n");
    expect(errors).toContain("expected 1–8 behavioral AC checkboxes");
    expect(errors).toContain("expected 1–3 implementation milestones");
  });

  it("detects ID reuse without imposing new rules on old task bodies", () => {
    const doc = task();
    expect(
      checkTaskContracts([
        doc,
        { path: "tasks/9001-other.md", text: "# Old task\n" },
      ]),
    ).toContain(`${doc.path}: duplicate task ID 9001`);
  });

  it("resolves exact dependencies, including historical IDs with multiple records", () => {
    const doc = changed(
      "**Depends on:** none",
      "**Depends on:** [428](428-current.md)",
    );
    const existing = [
      { path: "tasks/428-current.md", text: "# Existing task\n" },
      { path: "tasks/428-history.md", text: "# Preserved historical record\n" },
    ];
    expect(checkTaskContracts([doc, ...existing])).toEqual([]);
    expect(checkTaskContracts([doc]).join("\n")).toContain(
      "invalid task dependency",
    );
    doc.text = doc.text.replace(
      "[428](428-current.md)",
      "[429](428-current.md)",
    );
    expect(checkTaskContracts([doc, ...existing]).join("\n")).toContain(
      "invalid task dependency",
    );
  });

  it.each([
    ["[9001](9001-inspect-command.md)", "task cannot depend on itself"],
    ["later", "Depends on must be none or exact numbered-task links"],
    ["[428](../428-current.md)", "invalid task dependency"],
    ["[428](https://example.com/428-current.md)", "invalid task dependency"],
  ])("rejects unusable dependency %s", (dependency, expected) => {
    expect(
      checkTaskContracts([
        changed("**Depends on:** none", `**Depends on:** ${dependency}`),
      ]).join("\n"),
    ).toContain(expected);
  });
});
