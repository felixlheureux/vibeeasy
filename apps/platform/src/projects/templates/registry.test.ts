import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
  BASIC_INITIAL_SHA,
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
  GAME_INITIAL_SHA,
  GAME_SOURCE_REF,
  GAME_VERSION_ID,
  RETAINED_APP_INITIAL_SHA,
  RETAINED_APP_SOURCE_REF,
  SOURCE_ONLY_ACCEPTANCE_REF,
  SOURCE_ONLY_ACCEPTANCE_SHA,
  SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
  templateSource,
  WEBSITE_INITIAL_SHA,
  WEBSITE_SOURCE_REF,
  WEBSITE_VERSION_ID,
} from "./registry.js";

describe("immutable bundled template source", () => {
  it("retains exact Website text and binary source with fail-closed selectors", () => {
    const source = templateSource(WEBSITE_VERSION_ID, WEBSITE_SOURCE_REF);
    expect(
      `website/1/sha256:${createHash("sha256")
        .update(
          JSON.stringify({
            files: source.files,
            binaryFiles: source.binaryFiles,
          }),
        )
        .digest("hex")}`,
    ).toBe(WEBSITE_SOURCE_REF);
    expect(source.initialSha).toBe(WEBSITE_INITIAL_SHA);
    expect(Object.isFrozen(source.files)).toBe(true);
    expect(Object.isFrozen(source.binaryFiles)).toBe(true);
    expect(Object.keys(source.binaryFiles).sort()).toEqual([
      "public/og-default.png",
      "src/assets/landscape.png",
    ]);
    for (const bytes of Object.values(source.binaryFiles)) {
      const decoded = Buffer.from(bytes, "base64");
      expect(decoded.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(decoded.readUInt32BE(16)).toBe(1200);
      expect(decoded.readUInt32BE(20)).toBe(630);
    }
    expect(source.files[".gitignore"]).toContain(".astro/");
    expect(source.files["astro.config.mjs"]).toContain("VIBEEASY_PUBLIC_URL");
    expect(source.files["README.md"]).toContain("docs/database.md");
    expect(JSON.parse(source.files["wrangler.jsonc"] ?? "")).not.toHaveProperty(
      "d1_databases",
    );
    for (const [id, ref] of [
      [WEBSITE_VERSION_ID, BASIC_SOURCE_REF],
      [BASIC_VERSION_ID, WEBSITE_SOURCE_REF],
      [WEBSITE_VERSION_ID, null],
      ["missing", WEBSITE_SOURCE_REF],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
  it("retains exact standalone Game v1 and rejects mismatched selectors", () => {
    const { files, initialSha } = templateSource(
      GAME_VERSION_ID,
      GAME_SOURCE_REF,
    );
    expect(
      `game/1/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(GAME_SOURCE_REF);
    expect(initialSha).toBe(GAME_INITIAL_SHA);
    expect(JSON.parse(files["wrangler.jsonc"] ?? "").compatibility_date).toBe(
      "2026-09-18",
    );
    expect(Object.isFrozen(files)).toBe(true);
    for (const path of [
      ".gitignore",
      "README.md",
      "AGENTS.md",
      "docs/database.md",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tests/worker/server.runtime.test.ts",
      "src/game/scenes/GameScene.ts",
    ])
      expect(files).toHaveProperty(path);
    expect(JSON.parse(files["wrangler.jsonc"] ?? "")).not.toHaveProperty(
      "d1_databases",
    );
    expect(
      Object.keys(files).some((path) => path.startsWith("migrations/")),
    ).toBe(false);
    expect(files["AGENTS.md"]).toContain("## Database capability");
    expect(files["README.md"]).toContain("docs/database.md");
    for (const [id, ref] of [
      [GAME_VERSION_ID, APP_SOURCE_REF],
      [APP_VERSION_ID, GAME_SOURCE_REF],
      [GAME_VERSION_ID, null],
      [GAME_VERSION_ID, "game/2/missing"],
      ["missing", GAME_SOURCE_REF],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
  it("retains exact standalone Basic v1 and rejects mismatched selectors", () => {
    const { files, initialSha } = templateSource(
      BASIC_VERSION_ID,
      BASIC_SOURCE_REF,
    );
    expect(
      `basic/1/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(BASIC_SOURCE_REF);
    expect(initialSha).toBe(BASIC_INITIAL_SHA);
    expect(JSON.parse(files["wrangler.jsonc"] ?? "").compatibility_date).toBe(
      "2026-09-18",
    );
    expect(Object.isFrozen(files)).toBe(true);
    for (const path of [
      ".gitignore",
      "README.md",
      "AGENTS.md",
      "docs/database.md",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tests/worker/server.runtime.test.ts",
      "src/client/App.tsx",
    ])
      expect(files).toHaveProperty(path);
    expect(JSON.parse(files["wrangler.jsonc"] ?? "")).not.toHaveProperty(
      "d1_databases",
    );
    expect(
      Object.keys(files).some((path) => path.startsWith("migrations/")),
    ).toBe(false);
    expect(files["AGENTS.md"]).toContain("## Database capability");
    expect(files["README.md"]).toContain("docs/database.md");
    for (const [id, ref] of [
      [BASIC_VERSION_ID, APP_SOURCE_REF],
      [APP_VERSION_ID, BASIC_SOURCE_REF],
      [BASIC_VERSION_ID, null],
      [BASIC_VERSION_ID, "basic/2/missing"],
      ["missing", BASIC_SOURCE_REF],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
  it("retains an exact DB-less acceptance artifact without migration files", () => {
    const { files, initialSha } = templateSource(
      SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
      SOURCE_ONLY_ACCEPTANCE_REF,
    );
    expect(
      `acceptance-source-only/1/sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`,
    ).toBe(SOURCE_ONLY_ACCEPTANCE_REF);
    expect(initialSha).toBe(SOURCE_ONLY_ACCEPTANCE_SHA);
    expect(Object.isFrozen(files)).toBe(true);
    expect(JSON.parse(files["wrangler.jsonc"] ?? "")).not.toHaveProperty(
      "d1_databases",
    );
    expect(
      Object.keys(files).some((path) => path.startsWith("migrations/")),
    ).toBe(false);
    expect(() =>
      templateSource(APP_VERSION_ID, SOURCE_ONLY_ACCEPTANCE_REF),
    ).toThrow();
  });
  it("retains the previous App v1 bytes and packages the canonical development contract", () => {
    const retained = templateSource(APP_VERSION_ID, RETAINED_APP_SOURCE_REF);
    expect(
      `app/1/sha256:${createHash("sha256").update(JSON.stringify(retained.files)).digest("hex")}`,
    ).toBe(RETAINED_APP_SOURCE_REF);
    expect(retained.initialSha).toBe(RETAINED_APP_INITIAL_SHA);
    expect(retained.files["src/server/auth.ts"]).toContain(
      "createAuth(env: AppBindings)",
    );
    const source = templateSource(APP_VERSION_ID, APP_SOURCE_REF);
    for (const [path, text] of Object.entries(source.files))
      expect(text, path).toBe(
        readFileSync(
          new URL(`../../../../../templates/app/${path}`, import.meta.url),
          "utf8",
        ),
      );
    expect(source.files["src/shared/development-app.ts"]).toBe(
      readFileSync(
        new URL(
          "../../../../../packages/config/src/development-app.ts",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    expect(source.files["pnpm-lock.yaml"]).toBe(
      retained.files["pnpm-lock.yaml"],
    );
    expect(source.files["pnpm-workspace.yaml"]).toBe(
      retained.files["pnpm-workspace.yaml"],
    );
    expect(source.files["package.json"]).toBe(retained.files["package.json"]);
  });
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
      "src/server/auth.ts",
      "src/client/routes/login.tsx",
      "src/shared/auth-policy.ts",
    ])
      expect(files).toHaveProperty(path);
    expect(JSON.parse(files["package.json"] ?? "").scripts.check).toContain(
      "pnpm test",
    );
    expect(APP_VERSION_ID).toBe("01995b6f-0000-7000-8000-000000000004");
    expect(files["src/shared/auth-policy.ts"]).toContain(
      "PUBLIC_SIGNUP_ENABLED: boolean = true",
    );
    expect(files["src/server/db/schema.ts"]).toContain("userId");
    expect(files["src/server/auth.ts"]).toContain(
      'cookiePrefix: "vibeeasy-app"',
    );
    expect(files).not.toHaveProperty("src/client/routes/setup.tsx");
    expect(
      Object.keys(files).some((path) =>
        /server\/accounts|internal-accounts|first-user|recovery/.test(path),
      ),
    ).toBe(false);
    expect(files["src/server/auth.ts"]).not.toContain("admin(");
    expect(files["src/server/db/schema.ts"]).not.toContain("firstUser");
    expect(() =>
      templateSource(
        APP_VERSION_ID,
        "app/1/sha256:c5e06f55f7496c06a22010cb610561c1838d3d3ad738e10bc412ed1cd6bb2160",
      ),
    ).toThrow(expect.objectContaining({ code: "project.provisioning" }));
    expect(() =>
      templateSource(
        APP_VERSION_ID,
        "app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76",
      ),
    ).toThrow(expect.objectContaining({ code: "project.provisioning" }));
    for (const [id, ref] of [
      [APP_VERSION_ID, BASIC_SOURCE_REF],
      [BASIC_VERSION_ID, APP_SOURCE_REF],
      [APP_VERSION_ID, null],
      [APP_VERSION_ID, "missing"],
      ["missing", APP_SOURCE_REF],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
  it("fails closed for unknown versions or a descriptor/version mismatch", () => {
    for (const [id, ref] of [
      ["missing", BASIC_SOURCE_REF],
      [BASIC_VERSION_ID, "missing"],
      [BASIC_VERSION_ID, null],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
});
