import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { loadingStyle } from "../packages/ui/src/loading-style.gen.js";

it("resolves shared color aliases in both themes from the editable values owner", () => {
  const theme = readFileSync("packages/ui/theme.css", "utf8");
  const stylesheet = readFileSync("packages/ui/style.css", "utf8");
  const light = theme.split(":root {")[1]?.split("}")[0] ?? "";
  const dark = theme.split(".dark {")[1]?.split("}")[0] ?? "";
  const roles = [
    ...stylesheet.matchAll(/--color-[\w-]+: var\((--[\w-]+)\)/g),
  ].map((match) => match[1]);
  expect(roles.length).toBeGreaterThan(0);
  for (const role of roles) {
    // Each semantic utility must have a concrete value in each appearance.
    for (const appearance of [light, dark]) {
      const declarations = [
        ...appearance.matchAll(new RegExp(`${role}:\\s*([^;]+);`, "g")),
      ];
      expect(declarations, role).toHaveLength(1);
      expect(declarations[0]?.[1]?.trim(), role).toBeTruthy();
      expect(declarations[0]?.[1], role).not.toContain("var(");
    }
  }
  expect(stylesheet.match(/@import "\.\/theme.css";/g)).toHaveLength(1);
  expect(stylesheet).not.toMatch(/--[\w-]+:\s*(?:oklch|#[\da-f])/i);
});

it("embeds the same theme in script-free loading documents without unresolved imports", () => {
  const theme = readFileSync("packages/ui/theme.css", "utf8");
  const loading = readFileSync("packages/ui/loading.css", "utf8");
  expect(loadingStyle).toContain(loading);
  expect(loadingStyle).toContain("@media (prefers-color-scheme: dark)");
  const dark = theme.split(".dark {")[1];
  expect(dark).toBeTruthy();
  expect(loadingStyle).toContain(dark as string);
  expect(loadingStyle).not.toContain("@import");
  expect(loading).not.toMatch(/--background\s*:/);
});
