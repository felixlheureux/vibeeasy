import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../../", import.meta.url));
const publicUrl = "https://site.example.invalid/";
const { Miniflare } = createRequire(
  realpathSync(join(source, "node_modules/wrangler/package.json")),
)("miniflare");
const read = (root, path) => readFileSync(join(root, path), "utf8");
const walk = (root) =>
  readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });

for (const site of [publicUrl, undefined]) {
  test(
    site
      ? "Live build has canonical static SEO, responsive images and a real Worker health seam"
      : "build without public coordinate omits canonical/sitemap and discourages indexing",
    async () => {
      const root = mkdtempSync(join(tmpdir(), "website-build-"));
      let runtime;
      try {
        for (const path of [
          "package.json",
          "astro.config.mjs",
          "wrangler.jsonc",
          "tsconfig.json",
          "src",
          "public",
        ])
          cpSync(join(source, path), join(root, path), { recursive: true });
        symlinkSync(
          join(source, "node_modules"),
          join(root, "node_modules"),
          "dir",
        );
        // A source .env cannot replace the platform-owned process coordinate.
        if (site)
          writeFileSync(
            join(root, ".env.production"),
            "VIBEEASY_PUBLIC_URL=https://wrong.example.invalid",
          );
        const env = {
          ...process.env,
          CI: "true",
          ASTRO_TELEMETRY_DISABLED: "1",
          WRANGLER_SEND_METRICS: "false",
          CLOUDFLARE_SEND_METRICS: "false",
        };
        delete env.VIBEEASY_PUBLIC_URL;
        if (site) env.VIBEEASY_PUBLIC_URL = site;
        execFileSync(
          process.execPath,
          [join(source, "node_modules/astro/bin/astro.mjs"), "build"],
          {
            cwd: root,
            env,
            timeout: 30_000,
            maxBuffer: 1024 * 1024,
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
        const assets = join(root, "dist/client");
        for (const [path, title, description] of [
          [
            "",
            "Fieldwork — Room for good ideas",
            "A quiet space for thoughtful work, fresh perspectives and ideas worth sharing.",
          ],
          [
            "about/",
            "About — Fieldwork",
            "Get to know the ideas and approach behind Fieldwork.",
          ],
          [
            "contact/",
            "Contact — Fieldwork",
            "Find a way to start a conversation with Fieldwork.",
          ],
        ]) {
          const html = read(assets, `${path}index.html`);
          assert.match(html, /<html lang="en">/);
          assert.ok(html.includes(`<title>${title}</title>`));
          assert.ok(
            html.includes(`name="description" content="${description}"`),
          );
          for (const [attribute, value] of [
            ["og:title", title],
            ["og:description", description],
            ["twitter:title", title],
            ["twitter:description", description],
          ])
            assert.ok(
              html.includes(
                `${attribute.startsWith("og:") ? "property" : "name"}="${attribute}" content="${value}"`,
              ),
            );
          assert.match(
            html,
            /name="twitter:card" content="summary_large_image"/,
          );
          assert.match(html, /<main id="main"/);
          assert.match(html, /aria-current="page"/);
          assert.doesNotMatch(html, /astro-island|<script|<form/);
          assert.doesNotMatch(html, /wrong\.example\.invalid/);
          if (site) {
            assert.ok(
              html.includes(
                `rel="canonical" href="${new URL(path, site).href}"`,
              ),
            );
            assert.ok(
              html.includes(
                `property="og:url" content="${new URL(path, site).href}"`,
              ),
            );
            assert.ok(
              html.includes(
                `property="og:image" content="${site}og-default.png"`,
              ),
            );
            assert.ok(
              html.includes(
                `name="twitter:image" content="${site}og-default.png"`,
              ),
            );
            assert.match(html, /name="robots" content="index, follow"/);
          } else {
            assert.doesNotMatch(
              html,
              /rel="canonical"|rel="sitemap"|property="og:url"|property="og:image"|name="twitter:image"/,
            );
            assert.match(html, /name="robots" content="noindex, nofollow"/);
            assert.doesNotMatch(html, /localhost|example\.invalid/);
          }
        }
        const home = read(assets, "index.html");
        assert.match(home, /<img[^>]+width="1200"[^>]+height="630"/);
        assert.match(home, /loading="lazy"/);
        assert.match(home, /srcset="[^"]+480w[^"]+800w[^"]+1200w/);
        assert.match(
          home,
          /alt="An abstract sun above layered green and terracotta hills"/,
        );
        assert.ok(walk(assets).some((path) => path.endsWith(".webp")));
        assert.ok(existsSync(join(assets, "favicon.svg")));
        assert.ok(existsSync(join(assets, "og-default.png")));
        assert.ok(!walk(assets).some((path) => /\.(m?js)$/.test(path)));
        assert.ok(!existsSync(join(assets, "health")));
        if (site) {
          const sitemap = read(assets, "sitemap-0.xml");
          for (const path of ["", "about/", "contact/"])
            assert.ok(
              sitemap.includes(`<loc>${new URL(path, site).href}</loc>`),
            );
          assert.doesNotMatch(
            sitemap,
            /localhost|wrong\.example\.invalid|\/health|robots\.txt/,
          );
          assert.ok(
            read(assets, "sitemap-index.xml").includes(`${site}sitemap-0.xml`),
          );
          assert.equal(
            read(assets, "robots.txt"),
            `User-agent: *\nAllow: /\nSitemap: ${site}sitemap-index.xml\n`,
          );
        } else {
          assert.ok(!existsSync(join(assets, "sitemap-index.xml")));
          assert.equal(
            read(assets, "robots.txt"),
            "User-agent: *\nDisallow: /\n",
          );
        }
        const server = join(root, "dist/server");
        const config = JSON.parse(read(server, "wrangler.json"));
        for (const binding of [
          "d1_databases",
          "kv_namespaces",
          "images",
          "vars",
        ])
          assert.equal(
            Object.keys(config[binding] ?? {}).length,
            0,
            `${binding} must have no entries`,
          );
        const modules = Object.fromEntries(
          walk(server)
            .filter((path) => /\.(m?js)$/.test(path))
            .map((path) => [
              relative(server, path),
              { type: "esm", contents: readFileSync(path, "utf8") },
            ]),
        );
        runtime = new Miniflare({
          workers: [
            {
              config: {
                name: "website-build-proof",
                compatibilityDate: config.compatibility_date,
                compatibilityFlags: config.compatibility_flags,
                manifest: { mainModule: "entry.mjs", modules },
              },
            },
          ],
        });
        for (const pathname of ["/health", "/health/"]) {
          const response = await runtime.dispatchFetch(
            `https://runtime.invalid${pathname}`,
          );
          assert.equal(response.status, 200);
          assert.match(
            response.headers.get("content-type"),
            /application\/json/,
          );
          assert.deepEqual(await response.json(), { status: "ok" });
        }
      } finally {
        await runtime?.dispose();
        rmSync(root, { recursive: true, force: true });
      }
    },
  );
}
