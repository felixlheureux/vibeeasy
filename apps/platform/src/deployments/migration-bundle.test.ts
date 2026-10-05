import { expect, it } from "vitest";
import { MIGRATION_LIMITS, migrationBundle } from "./migration-bundle.js";

it("orders and hashes SQL bytes and manifest deterministically", () => {
  const files = [
    { name: "0002_second.sql", sql: "CREATE TABLE b(id);" },
    { name: "0001_first.sql", sql: "CREATE TABLE a(id);" },
  ];
  const bundle = migrationBundle(files);
  expect(bundle.files[0]?.name).toBe("0001_first.sql");
  expect(bundle.sha256).toBe(migrationBundle([...files].reverse()).sha256);
  expect(bundle.sha256).not.toBe(
    migrationBundle([{ ...files[0], sql: "CREATE TABLE b(other);" }, files[1]])
      .sha256,
  );
});
it.each(
  [
    [{ name: "../0001_x.sql", sql: "x" }],
    [
      { name: "0001_x.sql", sql: "x" },
      { name: "0001_y.sql", sql: "y" },
    ],
    [{ name: "0001_x.sql", sql: "" }],
    [
      {
        name: "0001_x.sql",
        sql: "é".repeat(MIGRATION_LIMITS.fileBytes / 2 + 1),
      },
    ],
  ].map((files) => ({ files })),
)("rejects unsafe or ambiguous bundle", ({ files }) => {
  expect(() => migrationBundle(files)).toThrow();
});
