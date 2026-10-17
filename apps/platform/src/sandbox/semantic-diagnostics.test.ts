import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import {
  discoverDiagnosticFiles,
  normalizeTsDiagnostics,
} from "../../semantic/diagnostics.mts";

const exec = promisify(execFile);

describe("semantic diagnostic normalization", () => {
  it("returns bounded fields without raw provider paths or related information", () => {
    const raw = [
      {
        code: 2322,
        category: "error",
        message: { message: "wrong type", next: [{ message: "details" }] },
        startLocation: { line: 2, offset: 3 },
        endLocation: { line: 2, offset: 6 },
        file: "/workspace/project/private.ts",
        relatedInformation: [{ secret: "not public" }],
      },
    ];
    expect(normalizeTsDiagnostics("src/index.ts", [raw], 1, 10)).toEqual({
      diagnostics: [
        {
          path: "src/index.ts",
          range: {
            start: { line: 2, character: 3 },
            end: { line: 2, character: 6 },
          },
          severity: "error",
          code: 2322,
          message: "wrong type",
        },
      ],
      truncated: false,
    });
    expect(
      normalizeTsDiagnostics("src/index.ts", [raw, raw], 1, 10).truncated,
    ).toBe(true);
    expect(
      normalizeTsDiagnostics(
        "src/index.ts",
        [
          [
            {
              ...raw[0],
              message: "Cannot find /workspace/project/private.ts",
            },
          ],
        ],
        1,
        100,
      ).diagnostics[0]?.message,
    ).toBe("Cannot find [path]");
  });

  it("counts UTF-8 message bytes before retaining diagnostics", () => {
    const item = {
      code: 1,
      category: "error",
      message: "ééé",
      startLocation: { line: 1, offset: 1 },
      endLocation: { line: 1, offset: 2 },
    };
    expect(
      normalizeTsDiagnostics("src/a.ts", [[item, item]], 2, 20, 7),
    ).toMatchObject({ diagnostics: [{ message: "ééé" }], truncated: true });
  });

  it("uses Git changes and expands a changed project config to workspace source", async () => {
    const root = await mkdtemp(join(tmpdir(), "vibe-diagnostics-"));
    try {
      await mkdir(join(root, "src"));
      await writeFile(join(root, "src", "one.ts"), "export const one = 1;\n");
      await writeFile(join(root, "src", "two.ts"), "export const two = 2;\n");
      await writeFile(join(root, "tsconfig.json"), "{}\n");
      await exec("git", ["init"], { cwd: root });
      await exec("git", ["add", "."], { cwd: root });
      await exec(
        "git",
        [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.com",
          "commit",
          "-m",
          "base",
        ],
        { cwd: root },
      );
      await writeFile(join(root, "src", "one.ts"), "export const one = 3;\n");
      const before = await discoverDiagnosticFiles(
        root,
        "changed",
        100,
        Date.now() + 5000,
      );
      expect(before.files.map((file: { path: string }) => file.path)).toEqual([
        "src/one.ts",
      ]);
      await writeFile(
        join(root, "tsconfig.json"),
        '{"compilerOptions":{"strict":true}}\n',
      );
      const after = await discoverDiagnosticFiles(
        root,
        "changed",
        100,
        Date.now() + 5000,
      );
      expect(
        after.files.map((file: { path: string }) => file.path).sort(),
      ).toEqual(["src/one.ts", "src/two.ts"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
