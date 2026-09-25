import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkArchitecture } from "../scripts/check-architecture.mjs";

describe("architecture and boundary enforcement", () => {
  it("passes against current repository", () => {
    const result = checkArchitecture();
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.details.checkedFilesCount).toBeGreaterThan(10);
    expect(result.details.enforcedRules.length).toBeGreaterThan(0);
  });

  describe("failure detection against boundary violations", () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = join(
        tmpdir(),
        `vibeeasy-arch-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      mkdirSync(tempDir, { recursive: true });
    });

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true });
    });

    it("detects forbidden apps/auth import in platform", () => {
      const dir = join(tempDir, "apps/platform/src/http");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "bad-auth.ts"),
        'import { auth } from "../../../auth/src/index.js";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("Forbidden auth boundary import"),
        ),
      ).toBe(true);
    });

    it("detects better-auth import in product domain (projects)", () => {
      const dir = join(tempDir, "apps/platform/src/projects");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "service.ts"),
        'import { betterAuth } from "better-auth";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not import Better Auth implementation"),
        ),
      ).toBe(true);
    });

    it("detects @cloudflare/sandbox import outside sandbox adapter", () => {
      const dir = join(tempDir, "apps/platform/src/ide");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "service.ts"),
        'import { getSandbox } from "@cloudflare/sandbox";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not import @cloudflare/sandbox directly"),
        ),
      ).toBe(true);
    });

    it("detects ide import in deployments", () => {
      const dir = join(tempDir, "apps/platform/src/deployments");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "service.ts"),
        'import { HeadlessIdeService } from "../ide/service.js";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not depend on IDE domain"),
        ),
      ).toBe(true);
    });

    it("detects direct database import in transport", () => {
      const dir = join(tempDir, "apps/platform/src/ide");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "http.ts"),
        'import { db } from "@vibeeasy/db";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must not import database directly"),
        ),
      ).toBe(true);
    });

    it("detects database/provider import in packages/protocol", () => {
      const dir = join(tempDir, "packages/protocol/src");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "bad.ts"),
        'import { schema } from "@vibeeasy/db";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(
        result.errors.some((e: string) =>
          e.includes("must remain pure cross-runtime"),
        ),
      ).toBe(true);
    });

    it("detects legacy Project-as-App service/coordinator vocabulary", () => {
      const dir = join(tempDir, "apps/platform/src/ide");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "legacy.ts"),
        "export class ProjectCoordinator {}\nexport class AppsService {}\n",
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(result.errors.some((e: string) => e.includes("ProjectCoordinator"))).toBe(
        true,
      );
      expect(result.errors.some((e: string) => e.includes("AppsService"))).toBe(
        true,
      );
    });

    it("detects legacy Project workspace root and constant", () => {
      const dir = join(tempDir, "apps/platform/src/sandbox");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "legacy.ts"),
        'export const PROJECT_DIR = "/workspace/project";\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(result.errors.some((e: string) => e.includes("PROJECT_DIR"))).toBe(true);
      expect(
        result.errors.some((e: string) => e.includes("/workspace/project")),
      ).toBe(true);
    });

    it("detects app_id in Project-owned active code", () => {
      const dir = join(tempDir, "apps/platform/src/projects");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "legacy.ts"),
        'export const input = { app_id: "legacy" };\n',
      );

      const result = checkArchitecture({ rootDir: tempDir });
      expect(result.ok).toBe(false);
      expect(result.errors.some((e: string) => e.includes("app_id"))).toBe(true);
    });
  });
});
