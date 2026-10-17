import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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
  SOURCE_ONLY_ACCEPTANCE_REF,
  SOURCE_ONLY_ACCEPTANCE_SHA,
  SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
  templateSource,
  WEBSITE_INITIAL_SHA,
  WEBSITE_SOURCE_REF,
  WEBSITE_VERSION_ID,
} from "./registry.js";

describe("immutable bundled template source", () => {
  // Authoring-only Notes fixture optimization is distributed only by a later
  // explicit App publication; the retained v1 bytes remain digest/Git checked.
  const unpublishedAppNotesTest = (id: string, path: string) =>
    id === APP_VERSION_ID && path === "tests/worker/notes.runtime.test.ts";
  it("retains exact Website text and binary source with fail-closed selectors", () => {
    const source = templateSource(WEBSITE_VERSION_ID, WEBSITE_SOURCE_REF);
    expect(
      `website/2/sha256:${createHash("sha256")
        .update(
          JSON.stringify({
            files: source.files,
            binaryFiles: source.binaryFiles,
          }),
        )
        .digest("hex")}`,
    ).toBe(WEBSITE_SOURCE_REF);
    expect(source.initialSha).toBe(WEBSITE_INITIAL_SHA);
    expect(source.files).not.toHaveProperty("tests/node/build.test.mjs");
    expect(source.files).toHaveProperty("tests/node/routes.test.ts");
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
    const websiteScripts = JSON.parse(
      source.files["package.json"] ?? "{}",
    ).scripts;
    expect(websiteScripts.check).toBe(
      "corepack pnpm typecheck && corepack pnpm test",
    );
    expect(websiteScripts.test).toBe("node --test tests/node/*.test.ts");
    expect(websiteScripts.build).toBe("astro build");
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
  it("retains Website v1 for existing Project descriptors", () => {
    const source = templateSource(
      "01995b6f-0000-7000-8000-000000000007",
      "website/1/sha256:4289e1bf771afa0bc3979a5338f5a6a13aef3de4bddefd202f1e3ed87965b0c8",
    );
    expect(source.initialSha).toBe("fd1aa90695332b1475b3ad53838e27f12092e2e9");
    expect(source.files).toHaveProperty("tests/node/build.test.mjs");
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
  it("packages the canonical standalone development contract except the unpublished Notes test", () => {
    const source = templateSource(APP_VERSION_ID, APP_SOURCE_REF);
    for (const [path, text] of Object.entries(source.files)) {
      if (unpublishedAppNotesTest(APP_VERSION_ID, path)) continue;
      expect(text, path).toBe(
        readFileSync(
          new URL(`../../../../../templates/app/${path}`, import.meta.url),
          "utf8",
        ),
      );
    }
    expect(source.files["src/shared/development-app.ts"]).toBe(
      readFileSync(
        new URL(
          "../../../../../packages/config/src/development-app.ts",
          import.meta.url,
        ),
        "utf8",
      ),
    );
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
  it("ships only preview-free payloads and rejects retired bootstrap references", () => {
    for (const [id, ref, name] of [
      [APP_VERSION_ID, APP_SOURCE_REF, "app"],
      [BASIC_VERSION_ID, BASIC_SOURCE_REF, "basic"],
      [GAME_VERSION_ID, GAME_SOURCE_REF, "game"],
      [WEBSITE_VERSION_ID, WEBSITE_SOURCE_REF, "website"],
      [SOURCE_ONLY_ACCEPTANCE_VERSION_ID, SOURCE_ONLY_ACCEPTANCE_REF, "basic"],
    ]) {
      const source = templateSource(id ?? "", ref ?? null);
      for (const [path, text] of Object.entries(source.files)) {
        expect(path).not.toMatch(/working-app-bridge/);
        expect(text).not.toMatch(
          /VIBEEASY_DASHBOARD_ORIGIN|virtual:vibeeasy-working-app|vibeeasy-working-app|workingAppBridge/,
        );
        if (unpublishedAppNotesTest(id ?? "", path)) continue;
        expect(text, `${name}/${path}`).toBe(
          readFileSync(
            new URL(
              `../../../../../templates/${name}/${path}`,
              import.meta.url,
            ),
            "utf8",
          ),
        );
      }
    }
    for (const [id, ref] of [
      [
        APP_VERSION_ID,
        "app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0",
      ],
      [
        APP_VERSION_ID,
        "app/1/sha256:3b02ebd05a03590e9a078101bea2aee77e1918e779fa6828aa94318c96d3142e",
      ],
      [
        BASIC_VERSION_ID,
        "basic/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d",
      ],
      [
        GAME_VERSION_ID,
        "game/1/sha256:95ecdca17c8a6222a4936c84e7dc442a5396f90f58291bcaf98e83ba7e6e1190",
      ],
      [
        SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
        "acceptance-source-only/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d",
      ],
    ])
      expect(() => templateSource(id ?? "", ref ?? null)).toThrow(
        expect.objectContaining({ code: "project.provisioning" }),
      );
  });
  it("reproduces each initial Git identity from exact text and binary bytes", () => {
    for (const [id, ref] of [
      [APP_VERSION_ID, APP_SOURCE_REF],
      [BASIC_VERSION_ID, BASIC_SOURCE_REF],
      [GAME_VERSION_ID, GAME_SOURCE_REF],
      [WEBSITE_VERSION_ID, WEBSITE_SOURCE_REF],
      [SOURCE_ONLY_ACCEPTANCE_VERSION_ID, SOURCE_ONLY_ACCEPTANCE_REF],
    ]) {
      const source = templateSource(id ?? "", ref ?? null);
      const cwd = mkdtempSync(join(tmpdir(), "vibeeasy-template-identity-"));
      try {
        for (const [path, content] of Object.entries(source.files)) {
          mkdirSync(dirname(join(cwd, path)), { recursive: true });
          writeFileSync(join(cwd, path), content);
        }
        for (const [path, content] of Object.entries(source.binaryFiles)) {
          mkdirSync(dirname(join(cwd, path)), { recursive: true });
          writeFileSync(join(cwd, path), Buffer.from(content, "base64"));
        }
        const git = (...args: string[]) =>
          execFileSync("git", args, {
            cwd,
            env: {
              ...process.env,
              GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
              GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
            },
            stdio: ["ignore", "pipe", "pipe"],
          })
            .toString()
            .trim();
        git(
          "init",
          "--template=",
          "--object-format=sha1",
          "--initial-branch=vibeeasy/dev",
        );
        git("-c", "core.autocrlf=false", "add", "--all");
        git(
          "-c",
          "user.name=VibeEasy",
          "-c",
          "user.email=platform@vibeeasy.dev",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-m",
          `Template ${ref}`,
        );
        expect(git("rev-parse", "HEAD"), ref).toBe(source.initialSha);
        expect(git("status", "--porcelain")).toBe("");
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    }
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
