import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as ts from "typescript";
import { expect, it } from "vitest";
import { nativeBrowserScript } from "./native-browser.js";

it("retains the native fixture cause, redacts its synthetic credentials and settles exact files/browser on failure", async () => {
  const directory = mkdtempSync(join(tmpdir(), "vibeeasy-native-script-"));
  try {
    const image = join(directory, "image.mjs");
    // Narrow image boundary stub: proves driver failure/cleanup, not Chromium behavior.
    writeFileSync(
      image,
      `import {writeFile} from 'node:fs/promises';
export const expect=()=>{};
export const chromium={launch:async()=>({newPage:async()=>({setDefaultTimeout(){}}),close:async()=>writeFile(${JSON.stringify(join(directory, "closed"))},'closed')})};`,
    );
    const script = (
      await nativeBrowserScript(
        "throw new Error('source module unavailable password=synthetic-private-value');",
        ["synthetic-private-value"],
      )
    )
      .replace(
        "/opt/vibeeasy-playwright/node_modules/playwright/test.mjs",
        pathToFileURL(image).href,
      )
      .replace("/workspace/.vibeeasy/verification/", `${directory}/`);
    const result = spawnSync(process.execPath, ["--input-type=module"], {
      input: script,
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("source module unavailable");
    expect(result.stderr).not.toContain("synthetic-private-value");
    expect(result.stdout).toBe("");
    expect(readFileSync(join(directory, "closed"), "utf8")).toBe("closed");
    expect(readdirSync(directory).sort()).toEqual(["closed", "image.mjs"]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it("compiles every migrated finite browser body against the image-owned assertion export", async () => {
  const files = [
    "app-authentication",
    "app-template",
    "basic-template",
    "website-template",
    "game-template",
    "golden",
    "source-integrity",
    "optional-database",
  ];
  let compiled = 0;
  for (const name of files) {
    const path = `tests/cloud/${name}.cloud.test.ts`;
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const bodies: string[] = [];
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ["verifyNativeBrowser", "native"].includes(
          node.expression.getText(source),
        )
      ) {
        const argument =
          node.arguments[node.expression.getText(source) === "native" ? 0 : 2];
        if (argument && ts.isTemplateExpression(argument)) {
          bodies.push(
            argument.head.text +
              argument.templateSpans
                .map((span) => `"fixture"${span.literal.text}`)
                .join(""),
          );
        } else if (argument && ts.isNoSubstitutionTemplateLiteral(argument))
          bodies.push(argument.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    expect(bodies.length, path).toBeGreaterThan(0);
    for (const body of bodies) {
      const script = await nativeBrowserScript(body);
      expect(script).toContain(
        "/opt/vibeeasy-playwright/node_modules/playwright/test.mjs",
      );
      const checked = spawnSync(
        process.execPath,
        ["--input-type=module", "--check"],
        { input: script, encoding: "utf8" },
      );
      expect(checked.status, checked.stderr).toBe(0);
      compiled++;
    }
  }
  expect(compiled).toBeGreaterThan(files.length);
});
