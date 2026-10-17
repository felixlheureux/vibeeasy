import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canonicalSourceManifest,
  encodeSourceManifest,
  parseSourceManifest,
} from "./manifest.js";
import { sourcePathDecision } from "./policy.js";

const sha256 = "a".repeat(64);
const file = (path: string, size = 1, executable = false) => ({
  path,
  sha256,
  size,
  executable,
  type: "file",
});

describe("complete source manifest", () => {
  it("uses sorted, byte-stable identity and changes for byte, path or mode", async () => {
    const files = [
      file("src/é.ts"),
      file(".env.example", 0),
      file("public/picture.png", 5),
    ];
    const baseline = await encodeSourceManifest(files);
    expect((await encodeSourceManifest([...files].reverse())).revision).toBe(
      baseline.revision,
    );
    expect((await parseSourceManifest(baseline.bytes)).revision).toBe(
      baseline.revision,
    );
    expect(baseline.manifest.entries.map((entry) => entry.path)).toEqual([
      ".env.example",
      "public/picture.png",
      "src/é.ts",
    ]);
    for (const changed of [
      [file("src/é.ts", 1, true), ...files.slice(1)],
      [file("src/é.ts", 2), ...files.slice(1)],
      [file("src/e.ts"), ...files.slice(1)],
      [{ ...file("src/é.ts"), sha256: "b".repeat(64) }, ...files.slice(1)],
    ])
      expect((await encodeSourceManifest(changed)).revision).not.toBe(
        baseline.revision,
      );
    await expect(
      parseSourceManifest(
        new TextEncoder().encode(
          JSON.stringify({
            entries: baseline.manifest.entries,
            format: "vibeeasy-source/1",
          }),
        ),
      ),
    ).rejects.toThrow(/noncanonical/);
  });

  it("rejects unsupported, colliding, escaping and excluded files", () => {
    for (const path of [
      "",
      "/absolute",
      "../escape",
      "src//x",
      "src/./x",
      "C:/drive",
      "src\\x",
      "bad\0name",
      "\ud800",
    ])
      expect(() => canonicalSourceManifest([file(path)])).toThrow();
    for (const path of [
      ".git/config",
      "src/.env",
      "node_modules/a",
      "src/.wrangler/state",
      "dist/out",
      ".vibeeasy-source-capture/part",
    ])
      expect(() => canonicalSourceManifest([file(path)])).toThrow(/excluded/);
    expect(() => canonicalSourceManifest([file("a"), file("a/b")])).toThrow(
      /path_collision/,
    );
    expect(() => canonicalSourceManifest([file("a"), file("a")])).toThrow(
      /path_collision/,
    );
    expect(() =>
      canonicalSourceManifest([{ ...file("link"), type: "symlink" }]),
    ).toThrow(/unsupported_entry/);
    expect(() =>
      canonicalSourceManifest([{ ...file("special"), mode: 0o4755 }]),
    ).toThrow(/unsupported_entry/);
  });

  it("bounds entries, path, file, tree and manifest before publishing", async () => {
    const limits = {
      maxSourceArchiveEntries: 1,
      maxSourceArchivePathBytes: 3,
      maxSourceArchiveEntryBytes: 2,
      maxExpandedSourceArchiveBytes: 2,
      maxSourceManifestBytes: 200,
    };
    expect(() =>
      canonicalSourceManifest([file("a"), file("b")], limits as never),
    ).toThrow(/entry_limit/);
    expect(() =>
      canonicalSourceManifest([file("abcd")], limits as never),
    ).toThrow(/path_limit/);
    expect(() =>
      canonicalSourceManifest([file("a", 3)], limits as never),
    ).toThrow(/file_limit/);
    expect(() =>
      canonicalSourceManifest([file("a", 2), file("b", 1)], {
        ...limits,
        maxSourceArchiveEntries: 2,
      } as never),
    ).toThrow(/tree_limit/);
    expect(() =>
      canonicalSourceManifest([file("a")], {
        ...limits,
        maxSourceManifestBytes: 10,
      } as never),
    ).toThrow(/manifest_limit/);
    await expect(
      parseSourceManifest(new Uint8Array(201), limits as never),
    ).rejects.toThrow(/manifest_limit/);
  });

  it("ignores Git hints while retaining template source and excluding runtime state", () => {
    for (const path of [
      ".gitignore",
      "pnpm-lock.yaml",
      "migrations/0000.sql",
      "public/image.png",
      "src/nested/dist/source.ts",
      "src/.env.example",
      "src/empty",
      "src/binary",
    ])
      expect(sourcePathDecision(path)).toEqual({ include: true });
    for (const path of [
      "dist/output.js",
      "src/node_modules/x",
      "src/.cache/x",
      "src/.env.local",
      ".dev.vars",
      ".git/index",
    ])
      expect(sourcePathDecision(path).include).toBe(false);
    for (const [template, required] of Object.entries({
      app: [
        "pnpm-lock.yaml",
        "migrations/0000_amused_chronomancer.sql",
        "public/favicon.svg",
      ],
      basic: ["pnpm-lock.yaml", "src/client/App.tsx", "public/favicon.svg"],
      website: [
        "pnpm-lock.yaml",
        "src/assets/landscape.png",
        "public/og-default.png",
      ],
      game: [
        "pnpm-lock.yaml",
        "src/game/scenes/BootScene.ts",
        "public/favicon.svg",
      ],
    }))
      for (const path of required) {
        expect(
          existsSync(
            new URL(
              `../../../../templates/${template}/${path}`,
              import.meta.url,
            ).pathname,
          ),
        ).toBe(true);
        expect(sourcePathDecision(path)).toEqual({ include: true });
      }
    // Changing ignore contents does not enter the policy decision.
    expect(sourcePathDecision("src/new-ignored-asset.png")).toEqual({
      include: true,
    });
  });
});
