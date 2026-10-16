import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkTaskContracts } from "./task-contract.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const activeDocs = [
  "README.md",
  "AGENTS.md",
  "docs/README.md",
  "docs/debugging.md",
  "docs/design-system.md",
  "docs/first-project-experience.md",
  "docs/dashboard-view-design.md",
  "docs/task-authoring.md",
  "docs/architecture.md",
  "docs/local-development.md",
  "docs/platform-infrastructure.md",
  "docs/app-standard.md",
  "docs/generated-app-database-recipe.md",
  "tasks/README.md",
  "tasks/TEMPLATE.md",
];

const historicalDocs = new Set([
  "docs/archive/typescript-rebuild-2026-09.md",
  "docs/archive/unified-platform-worker-decision-2026-09.md",
]);

const errors = [];

const queueCheck = spawnSync(
  "python3",
  ["-B", "scripts/runner_queue.py", "--check"],
  {
    cwd: root,
    encoding: "utf8",
    timeout: 10000,
    maxBuffer: 65536,
  },
);
if (queueCheck.error || queueCheck.status !== 0) {
  errors.push(
    `Task queue validation failed: ${queueCheck.error?.message ?? queueCheck.stderr.trim()}`,
  );
}

for (const file of activeDocs) {
  if (!existsSync(resolve(root, file))) {
    errors.push(`Missing required active document: ${file}`);
  }
}

for (const file of historicalDocs) {
  if (!existsSync(resolve(root, file))) {
    errors.push(`Missing archived document: ${file}`);
  }
}

for (const file of [
  "docs/rebuild-progress.md",
  "docs/unified-platform-worker.md",
]) {
  if (existsSync(resolve(root, file))) {
    errors.push(`Historical document remains in active docs root: ${file}`);
  }
}

const taskDocs = existsSync(resolve(root, "tasks"))
  ? readdirSync(resolve(root, "tasks"))
      .filter((name) => name.endsWith(".md"))
      .map((name) => `tasks/${name}`)
  : [];

const filesToCheck = [...new Set([...activeDocs, ...taskDocs])];
errors.push(
  ...checkTaskContracts(
    taskDocs.map((path) => ({
      path,
      text: readFileSync(resolve(root, path), "utf8"),
    })),
  ),
);
const markdownLink = /!?\[[^\]]*\]\(([^)]+)\)/g;

for (const file of filesToCheck) {
  const absoluteFile = resolve(root, file);
  if (!existsSync(absoluteFile)) continue;

  const text = readFileSync(absoluteFile, "utf8");
  for (const match of text.matchAll(markdownLink)) {
    let target = match[1]?.trim();
    if (!target) continue;

    if (target.startsWith("<") && target.endsWith(">")) {
      target = target.slice(1, -1);
    }

    if (
      target.startsWith("#") ||
      target.startsWith("http://") ||
      target.startsWith("https://") ||
      target.startsWith("mailto:")
    ) {
      continue;
    }

    // Markdown permits an optional title after the URL. Repo links do not use
    // spaces in paths, so retaining only the first token is sufficient here.
    target = target.split(/\s+/)[0] ?? "";
    const pathOnly = target.split("#", 1)[0]?.split("?", 1)[0];
    if (!pathOnly) continue;

    let decoded: string;
    try {
      decoded = decodeURIComponent(pathOnly);
    } catch {
      errors.push(`${file}: invalid encoded local link '${target}'`);
      continue;
    }

    const resolvedTarget = resolve(dirname(absoluteFile), decoded);
    const repoRelative = relative(root, resolvedTarget).replaceAll("\\", "/");

    if (!existsSync(resolvedTarget)) {
      errors.push(`${file}: broken local link '${target}' -> ${repoRelative}`);
      continue;
    }

    if (activeDocs.includes(file) && historicalDocs.has(repoRelative)) {
      errors.push(
        `${file}: active docs must not depend on historical document ${repoRelative}`,
      );
    }
  }
}

if (errors.length > 0) {
  console.error("Documentation checks failed:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `Documentation checks passed (${activeDocs.length} active docs, ${taskDocs.length} task docs).`,
);
