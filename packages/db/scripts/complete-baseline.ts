import { readFileSync, writeFileSync } from "node:fs";

// Drizzle owns all generated DDL and metadata. Its pinned generator does not
// describe triggers or seed data; retain those in the same initial migration.
const journal = JSON.parse(
  readFileSync("migrations/meta/_journal.json", "utf8"),
) as {
  entries: { idx: number; tag: string }[];
};
const first = journal.entries[0];
if (first?.idx !== 0 || !/^0000_[a-z0-9_]+$/.test(first.tag))
  throw new Error("Missing initial Drizzle baseline");
const path = `migrations/${first.tag}.sql`;
const generated = readFileSync(path, "utf8");
const supplement = readFileSync("baseline.sql", "utf8");
if (!generated.endsWith(supplement)) {
  if (generated.includes("-- Template bootstrap and invariants"))
    throw new Error(
      "Committed baseline supplement changed; use a new migration",
    );
  writeFileSync(path, `${generated}\n--> statement-breakpoint\n${supplement}`);
}
