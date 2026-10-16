import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkTestConventions } from "../scripts/check-test-conventions.ts";

describe("testing architecture and convention regression check", () => {
  it("passes against a controlled repository fixture", () => {
    const rootDir = mkdtempSync(join(tmpdir(), "vibeeasy-test-conv-positive-"));
    const files = {
      "package.json": { scripts: { test: "vitest run", check: "pnpm test" } },
      "apps/platform/package.json": {
        scripts: {
          test: "vitest run",
          "test:unit": "vitest run src/",
          "test:integration": "vitest run --config vitest.integration.config.ts",
          "test:runtime": "vitest run --config vitest.runtime.config.ts",
        },
      },
    };
    try {
      for (const [file, value] of Object.entries(files)) {
        const path = join(rootDir, file);
        mkdirSync(join(path, ".."), { recursive: true });
        writeFileSync(path, JSON.stringify(value));
      }
      const cloudTest = "tests/cloud/fixture.cloud.test.ts";
      const cloudPath = join(rootDir, cloudTest);
      mkdirSync(join(cloudPath, ".."), { recursive: true });
      writeFileSync(cloudPath, "export {};\n");
      writeFileSync(join(rootDir, "apps/platform/vitest.integration.config.ts"), 'export const include = ["tests/integration/"];\n');
      writeFileSync(join(rootDir, "apps/platform/vitest.runtime.config.ts"), 'export const include = ["tests/runtime/"];\n');

      const result = checkTestConventions({ rootDir });
      expect(result.ok).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.details.cloudTestFiles).toEqual([cloudTest]);
      expect(result.details.checkedPackages).toEqual(["root", "apps/platform"]);

      writeFileSync(join(rootDir, "apps/platform/vitest.integration.config.ts"), 'export const include = ["tests/runtime/"];\n');
      expect(checkTestConventions({ rootDir }).errors).toContain(
        "vitest.integration.config.ts must target tests/integration/",
      );
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  });

  describe("failure detection against known-bad samples", () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = join(
        tmpdir(),
        `vibeeasy-test-conv-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      mkdirSync(tempDir, { recursive: true });
    });

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true });
    });

    it("detects stale singular test/cloud path references", () => {
      const docsDir = join(tempDir, "docs");
      mkdirSync(docsDir, { recursive: true });
      writeFileSync(
        join(docsDir, "testing.md"),
        "Run the suite with: vitest run test/cloud/golden.test.ts\n",
      );

      const result = checkTestConventions({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("Stale singular test/cloud path reference"),
        ),
      ).toBe(true);
    });

    it("detects *.cloud.test.ts outside tests/cloud/", () => {
      const leakDir = join(tempDir, "apps/platform/tests");
      mkdirSync(leakDir, { recursive: true });
      writeFileSync(join(leakDir, "leaked.cloud.test.ts"), "export {};\n");

      const result = checkTestConventions({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("*.cloud.test.ts found outside tests/cloud/"),
        ),
      ).toBe(true);
    });

    it("detects forbidden .env.test file", () => {
      writeFileSync(join(tempDir, ".env.test"), "SECRET=val\n");

      const result = checkTestConventions({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("Forbidden file .env.test exists"),
        ),
      ).toBe(true);
    });

    it("keeps external local LLM acceptance outside ordinary scripts and test locations", () => {
      writeFileSync(join(tempDir, "package.json"), JSON.stringify({ scripts: { check: "pnpm test:llm:mcp:local" } }));
      writeFileSync(join(tempDir, "leaked.llm.test.ts"), "export {};\n");
      const result = checkTestConventions({ rootDir: tempDir });
      expect(result.errors.some((error) => error.includes("must not execute local LLM"))).toBe(true);
      expect(result.errors.some((error) => error.includes("outside tests/llm-mcp/"))).toBe(true);
    });

    it("detects raw process.env.VIBEEASY_CLOUD_TEST_* reads outside tests/cloud/config.ts", () => {
      const srcDir = join(tempDir, "apps/platform/src");
      mkdirSync(srcDir, { recursive: true });
      writeFileSync(
        join(srcDir, "leak.ts"),
        "const x = process.env.VIBEEASY_CLOUD_TEST_DATABASE_URL;\n",
      );

      const result = checkTestConventions({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes(
            "Raw process.env.VIBEEASY_CLOUD_TEST_* read found outside tests/cloud/config.ts",
          ),
        ),
      ).toBe(true);
    });

    it("detects platform ordinary test referencing VIBEEASY_CLOUD_TEST_", () => {
      const testDir = join(tempDir, "apps/platform/tests");
      mkdirSync(testDir, { recursive: true });
      writeFileSync(
        join(testDir, "sample.test.ts"),
        'const key = "VIBEEASY_CLOUD_TEST_TOKEN";\n',
      );

      const result = checkTestConventions({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("Ordinary platform test references VIBEEASY_CLOUD_TEST_"),
        ),
      ).toBe(true);
    });
  });
});
