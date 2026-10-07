import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
  STARTER_SOURCE_REF,
  STARTER_V2_SOURCE_REF,
  STARTER_V2_VERSION_ID,
  STARTER_VERSION_ID,
  templateSource,
} from "./registry.js";

describe("immutable bundled template source", () => {
  it("binds immutable App v1 to its complete standalone manifest", () => {
    const { files, initialSha } = templateSource(
      APP_VERSION_ID,
      APP_SOURCE_REF,
    );
    expect(
      `app/1/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(APP_SOURCE_REF);
    expect(initialSha).toBe(APP_INITIAL_SHA);
    expect(Object.isFrozen(files)).toBe(true);
    for (const path of [
      ".gitignore",
      "AGENTS.md",
      "README.md",
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tests/worker/notes.runtime.test.ts",
      "src/client/routeTree.gen.ts",
      "src/shared/contracts/notes.ts",
      "migrations/meta/_journal.json",
    ])
      expect(files).toHaveProperty(path);
    expect(JSON.parse(files["package.json"] ?? "").scripts.check).toContain(
      "pnpm test",
    );
    for (const [id, ref] of [
      [APP_VERSION_ID, STARTER_SOURCE_REF],
      [STARTER_VERSION_ID, APP_SOURCE_REF],
      [APP_VERSION_ID, null],
      [APP_VERSION_ID, "missing"],
      ["missing", APP_SOURCE_REF],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
  it("retains v1 while binding v2 to its exact development bridge manifest", () => {
    const { files } = templateSource(
      STARTER_V2_VERSION_ID,
      STARTER_V2_SOURCE_REF,
    );
    expect(
      `starter/2/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(STARTER_V2_SOURCE_REF);
    expect(files["working-app-bridge.ts"]).toContain('apply: "serve"');
    expect(files["vite.config.ts"]).toContain("VIBEEASY_DASHBOARD_ORIGIN");
    expect(
      templateSource(STARTER_VERSION_ID, STARTER_SOURCE_REF).files,
    ).not.toHaveProperty("working-app-bridge.ts");
    expect(() =>
      templateSource(STARTER_VERSION_ID, STARTER_V2_SOURCE_REF),
    ).toThrow();
    expect(() =>
      templateSource(STARTER_V2_VERSION_ID, STARTER_SOURCE_REF),
    ).toThrow();
  });
  it("binds starter v1 to its exact content and complete source manifest", () => {
    const { files } = templateSource(STARTER_VERSION_ID, STARTER_SOURCE_REF);
    expect(
      `starter/1/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(STARTER_SOURCE_REF);
    expect(Object.keys(files)).toContain(".gitignore");
    expect(Object.keys(files)).toContain("pnpm-lock.yaml");
    expect(Object.keys(files)).toContain("migrations/meta/_journal.json");
    for (const path of Object.keys(files))
      expect(path).toMatch(
        /^(?!\/|.*(?:^|\/)\.\.(?:\/|$)|\.git\/)[a-zA-Z0-9_./-]+$/,
      );
  });
  it("fails closed for unknown versions or a descriptor/version mismatch", () => {
    for (const [id, ref] of [
      ["missing", STARTER_SOURCE_REF],
      [STARTER_VERSION_ID, "missing"],
      [STARTER_VERSION_ID, null],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
});
