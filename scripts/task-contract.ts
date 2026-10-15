export interface TaskDocument {
  path: string;
  text: string;
}

const numberedTask = /^tasks\/([1-9]\d*)-[a-z0-9][a-z0-9-]*\.md$/;
const sections = [
  "Goal",
  "Scope",
  "Starting map and required context",
  "Decisions and invariants",
  "Behavior and acceptance",
  "Implementation plan",
  "Removal and documentation",
  "Verification",
  "Completion and delivery",
  "Completion record",
];
const statuses = new Set([
  "planned",
  "in_progress",
  "blocked",
  "awaiting_acceptance",
  "complete",
  "suspended",
]);

/** Structural checks only; old task records are deliberately not reassigned. */
export function checkTaskContracts(documents: TaskDocument[]): string[] {
  const errors: string[] = [];
  const byPath = new Map(documents.map((doc) => [doc.path, doc]));
  const byId = new Map<string, string[]>();
  for (const doc of documents) {
    const id = numberedTask.exec(doc.path)?.[1];
    if (id) byId.set(id, [...(byId.get(id) ?? []), doc.path]);
  }

  for (const doc of documents) {
    if (
      doc.path === "tasks/TEMPLATE.md" ||
      !/^\*\*Task contract:\*\*/m.test(doc.text)
    )
      continue;
    const fail = (message: string) => errors.push(`${doc.path}: ${message}`);
    const id = numberedTask.exec(doc.path)?.[1];
    if (!id) {
      fail("versioned executable task needs a numbered task filename");
      continue;
    }
    const field = (name: string): string => {
      const matches = [
        ...doc.text.matchAll(
          new RegExp(`^\\*\\*${name}:\\*\\*[ \\t]*(.*)$`, "gm"),
        ),
      ];
      const value = matches[0]?.[1]?.trim() ?? "";
      if (matches.length !== 1 || !value)
        fail(`expected one nonempty ${name} field`);
      return value;
    };
    if (field("Task contract") !== "2") fail("unsupported Task contract");
    if (
      !["implementation", "acceptance", "investigation"].includes(field("Kind"))
    )
      fail("invalid task Kind");
    const status = field("Status");
    if (!statuses.has(status)) fail("invalid task Status");
    if (!/^P\d+$/.test(field("Priority"))) fail("Priority must be P<number>");
    const questions = field("Open questions");
    if (!["blocked", "suspended"].includes(status) && questions !== "none")
      fail("unresolved questions require blocked or suspended status");
    if (!new RegExp(`^# Task ${id} — \\S.*$`, "m").test(doc.text))
      fail("Task heading must match filename ID and name an outcome");
    if ((byId.get(id)?.length ?? 0) > 1) fail(`duplicate task ID ${id}`);
    if (/\{\{TASK_[A-Z0-9_]+\}\}/.test(doc.text))
      fail("unresolved template placeholder");

    for (const section of sections) {
      const heading = `## ${section}`;
      const lines = doc.text.split("\n");
      const index = lines.indexOf(heading);
      if (index < 0) fail(`missing section: ${section}`);
      else {
        const next = lines.slice(index + 1).find((line) => line.trim());
        if (!next || next.startsWith("## ")) fail(`empty section: ${section}`);
      }
    }
    const acceptance =
      doc.text.split("## Behavior and acceptance\n")[1]?.split("\n## ")[0] ??
      "";
    const criteria = [
      ...acceptance.matchAll(/^- \[([ xX])\] AC([1-9]\d*):[ \t]+(.+)$/gm),
    ];
    if (criteria.length < 1 || criteria.length > 8)
      fail("expected 1–8 behavioral AC checkboxes");
    if (new Set(criteria.map((match) => match[2])).size !== criteria.length)
      fail("duplicate AC identifier");
    if ((acceptance.match(/^- \[[ xX]\]/gm)?.length ?? 0) !== criteria.length)
      fail("every acceptance checkbox needs an AC identifier and outcome");
    if (criteria.some((match) => /^(TODO|TBD|\?\?\?)$/.test(match[3] ?? "")))
      fail("unresolved acceptance outcome");
    if (status === "complete" && criteria.some((match) => match[1] === " "))
      fail("complete task has unchecked acceptance criteria");
    const milestones = doc.text.match(/^### Milestone \d+ — .+$/gm) ?? [];
    if (milestones.length < 1 || milestones.length > 3)
      fail("expected 1–3 implementation milestones");

    const dependencies = field("Depends on");
    if (dependencies === "none") continue;
    const links = [...dependencies.matchAll(/\[([1-9]\d*)\]\(([^)]+)\)/g)];
    if (
      links.length === 0 ||
      dependencies.replace(/\[[1-9]\d*\]\([^)]+\)/g, "").replace(/[,;\s]/g, "")
    )
      fail("Depends on must be none or exact numbered-task links");
    for (const link of links) {
      const target = `tasks/${link[2]}`;
      const targetId = numberedTask.exec(target)?.[1];
      if (!targetId || targetId !== link[1] || !byPath.has(target))
        fail(`invalid task dependency: ${link[0]}`);
      else if (targetId === id) fail("task cannot depend on itself");
    }
  }
  return errors;
}
