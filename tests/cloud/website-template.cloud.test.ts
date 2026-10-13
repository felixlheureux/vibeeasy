import { createHash, randomBytes } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import {
  DeploymentResourceSchema,
  ProductionResourceSchema,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  templateSource,
  WEBSITE_INITIAL_SHA,
  WEBSITE_SOURCE_REF,
  WEBSITE_VERSION_ID,
} from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { isEdgeAnalyticsScript } from "./providers/edge-analytics.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
function field(result: Record<string, unknown>, key: string): string {
  if (typeof result[key] !== "string")
    throw new Error(`PRODUCT: missing ${key}`);
  return result[key];
}

describe("hosted immutable Website starter", () => {
  it.each([
    "Working browser and HMR",
    "complete source-only recovery and Live",
  ] as const)("%s", async (journey) => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    // Reuse read-only source/checkpoint/candidate/D1 assertions; no temporary catalog.
    const inspection = new OptionalDatabaseFixture(release);
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { id: string; internalId: string }[] = [];
    let phase = "preflight";
    let primary: unknown;
    let creationUnknown = false;
    const report = (next: string) => {
      phase = next;
      console.info(
        "WEBSITE_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    let failures: unknown[] = [];
    try {
      await release.preflight();
      await world.cloudflare.verifyNativeTarget();
      const catalog = await release.db.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, "website"),
      });
      const version = await release.db.query.projectTemplateVersions.findFirst({
        where: eq(schema.projectTemplateVersions.id, WEBSITE_VERSION_ID),
      });
      expect(catalog?.activeVersionId).toBe(WEBSITE_VERSION_ID);
      expect(version).toMatchObject({
        templateKey: "website",
        sourceRef: WEBSITE_SOURCE_REF,
        databaseEnabled: false,
        accountsEnabled: false,
      });
      report("public OAuth and Website creation");
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      world.workspaceId = (
        await world.postgres.personalWorkspace(oauth.email)
      ).internalId;
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const client = world.client;
      creationUnknown = true;
      const resource = ProjectResourceSchema.parse(
        await createDashboardProject(
          config.platformUrl,
          oauth.identity().sessionCookie,
          {
            name: `Website ${runId}`,
            template: "website",
          },
        ),
      );
      const project = {
        id: resource.id,
        internalId: parseId("project", resource.id),
      };
      projects.push(project);
      creationUnknown = false;
      world.projectId = project.internalId;
      await release.recordProjects([project.internalId]);
      expect(resource.database_enabled).toBe(false);
      expect(resource).not.toHaveProperty("template_version_id");
      expect(resource).not.toHaveProperty("source_ref");
      const selected = await release.db.query.projects.findFirst({
        where: eq(schema.projects.id, project.internalId),
      });
      expect(selected?.templateVersionId).toBe(WEBSITE_VERSION_ID);
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: project.id, ...args });
      const exec = async (argv: string[]) => {
        const result = await call("workspace.exec", { argv });
        expect(result.execution_outcome).toBe("completed");
        expect(result.exit_code).toBe(0);
        expect(result.truncated).not.toBe(true);
        return field(result, "stdout").trim();
      };
      const read = async (path: string) =>
        field(await call("workspace.read", { path }), "content");
      const production = async () =>
        ProductionResourceSchema.parse(await call("production.inspect"));
      report("exact hydration, frozen install and check");
      const ensured = await call("workspace.ensure", {
        start_development_process: true,
      });
      expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
      expect(ensured).toMatchObject({
        workspace: { status: "ready" },
        preview: { status: "unknown" },
      });
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
        WEBSITE_INITIAL_SHA,
      );
      if (journey === "complete source-only recovery and Live") {
        const files = templateSource(
          WEBSITE_VERSION_ID,
          WEBSITE_SOURCE_REF,
        ).files;
        // Compare every retained line through bounded public reads, including the lockfile.
        for (const [path, content] of Object.entries(files)) {
          const lines = content.split("\n");
          for (let offset = 0; offset < lines.length; offset += 500) {
            const result = await call("workspace.read", {
              path,
              start_line: offset + 1,
            });
            expect(result.total_lines).toBe(lines.length);
            expect(result.end_line).toBe(Math.min(offset + 500, lines.length));
            expect(field(result, "content")).toBe(
              lines.slice(offset, offset + 500).join("\n"),
            );
          }
        }
        for (const [path, base64] of Object.entries(
          templateSource(WEBSITE_VERSION_ID, WEBSITE_SOURCE_REF).binaryFiles,
        )) {
          const digest = createHash("sha256")
            .update(Buffer.from(base64, "base64"))
            .digest("hex");
          expect(await exec(["sha256sum", path])).toBe(`${digest}  ${path}`);
        }
        await exec(["pnpm", "install", "--frozen-lockfile"]);
        await exec(["pnpm", "check"]);
        expect(await exec(["git", "status", "--porcelain"])).toBe("");
        expect(await exec(["test", "!", "-e", "migrations"])).toBe("");
        // Miniflare's explorer creates namespace metadata without a D1 binding.
        // Reuse the native no-D1 proof: no actual database/WAL/SHM files.
        expect(
          await exec([
            "sh",
            "-c",
            'if test -d "$1"; then find "$1" -type f -name "*.sqlite*" ! -name "metadata.sqlite" ! -name "metadata.sqlite-wal" ! -name "metadata.sqlite-shm" -print -quit; fi',
            "fixture",
            "/workspace/.vibeeasy/d1/v3/d1",
          ]),
        ).toBe("");
        expect(JSON.parse(await read("wrangler.jsonc"))).not.toHaveProperty(
          "d1_databases",
        );
        expect(await read("AGENTS.md")).toContain("projects.database.enable");
        expect(await read("README.md")).toContain("docs/database.md");
        expect(
          ProjectResourceSchema.parse(await call("projects.inspect"))
            .database_enabled,
        ).toBe(false);
      }
      report("Working UI/API and real HMR");
      const page = await world.browser.newPage();
      let hmrConnected = false;
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) hmrConnected = false;
      });
      page.on("console", (message) => {
        if (message.text() === "[vite] connected.") hmrConnected = true;
      });
      await world.dashboardPreview.navigate(
        page,
        oauth.identity(),
        project.id,
        {
          waitUntil: "domcontentloaded",
          timeout: 30_000,
        },
      );
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.name));
      await browserExpect(
        page.getByRole("heading", { name: "Room for good ideas." }),
      ).toBeVisible();
      report("Working health and SEO");
      const working = new URL(page.url()).origin;
      expect(
        await (await page.request.get(`${working}/health`)).json(),
      ).toEqual({ status: "ok" });
      await browserExpect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        "noindex, nofollow",
      );
      expect(
        await page
          .locator(
            'link[rel="canonical"], meta[property="og:url"], meta[property="og:image"]',
          )
          .count(),
      ).toBe(0);
      report("Working About navigation");
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "About", exact: true })
        .click();
      await browserExpect(page.getByRole("heading", { level: 1 })).toHaveText(
        "A thoughtfulstarting point.",
      );
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Contact", exact: true })
        .click();
      await browserExpect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Good things startwith hello.",
      );
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Home", exact: true })
        .click();
      report("Working source HMR");
      await browserExpect.poll(() => hmrConnected).toBe(true);
      const original = await read("src/pages/index.astro");
      const heading = `Website saved ${runId}`;
      const edited = original.replace("good ideas.", heading);
      await call("workspace.edit", {
        path: "src/pages/index.astro",
        old_text: "good ideas.",
        new_text: heading,
      });
      await browserExpect(
        page.getByRole("heading", { level: 1 }),
      ).toContainText(heading, { timeout: 60_000 });
      report("Working CSS HMR");
      // Astro content HMR reloads the document. Wait for the new pinned Vite
      // client connection before editing CSS, so the update cannot be missed.
      await browserExpect.poll(() => hmrConnected).toBe(true);
      const style = "src/styles/global.css";
      await call("workspace.edit", {
        path: style,
        old_text: ".intro {",
        new_text: ".intro { outline: 3px solid rgb(20, 40, 60);",
      });
      await browserExpect(page.locator(".intro")).toHaveCSS(
        "outline-color",
        "rgb(20, 40, 60)",
      );
      expect(errors).toEqual([]);
      if (journey === "complete source-only recovery and Live") {
        report("source-only checkpoint and physical replacement");
        await call("workspace.checkpoint", {
          message: `Website acceptance ${runId}`,
        });
        const desired = (await production()).desired;
        if (!desired)
          throw new Error("PRODUCT: checkpoint has no release intent");
        const checkpoint = await inspection.checkpoint(project.internalId);
        expect(checkpoint.checkpoint.snapshotId).toBeNull();
        expect(
          await world.cloudflare.inspectSourceObject(
            project.internalId,
            `development-source/v1/${checkpoint.source.providerBackupId}.tar.zst`,
          ),
        ).toEqual({ sizeBytes: checkpoint.source.sizeBytes });
        await call("workspace.edit", {
          path: "src/pages/index.astro",
          old_text: heading,
          new_text: `Unsaved ${runId}`,
        });
        await world.cloudflare.destroyPhysicalState(project.internalId);
        expect(await read("src/pages/index.astro")).toBe(edited);
        expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
          checkpoint.source.gitCommitSha,
        );
        const recovered = await call("workspace.ensure", {
          start_development_process: true,
        });
        expect(Object.hasOwn(recovered ?? {}, "preview_url")).toBe(false);
        expect(recovered).toMatchObject({
          workspace: { status: "ready" },
          preview: { status: "unknown" },
        });
        await world.dashboardPreview.navigate(
          page,
          oauth.identity(),
          project.id,
          {
            waitUntil: "domcontentloaded",
            timeout: 30_000,
          },
        );
        await browserExpect(
          page.getByRole("heading", { level: 1 }),
        ).toContainText(heading);
        expect(
          await (
            await page.request.get(`${new URL(page.url()).origin}/health`)
          ).json(),
        ).toEqual({ status: "ok" });
        report("Live release and no-D1 provider proof");
        const inspect = async () =>
          DeploymentResourceSchema.parse(
            await call("deployments.inspect", { deployment_id: desired.id }),
          );
        await expect
          .poll(async () => (await inspect()).status, {
            timeout: 600_000,
            interval: 1000,
          })
          .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
        const deployment = await inspect();
        expect(deployment.status).toBe("succeeded");
        for (const key of ["build", "publish", "health", "activate"])
          expect(
            deployment.steps.find((step) => step.key === key)?.status,
          ).toBe("succeeded");
        for (const key of ["database", "migrate"])
          expect(
            deployment.steps.find((step) => step.key === key)?.status,
          ).toBe("skipped");
        expect((await production()).current?.id).toBe(desired.id);
        expect(
          (
            await inspection.candidate(
              project.internalId,
              parseId("deployment", desired.id),
            )
          ).databaseId,
        ).toBeNull();
        await inspection.noDatabase(project.id);
        await world.cloudflare.inspectSnapshotAbsence(project.internalId);
        const url = (await production()).production_url;
        if (!url) throw new Error("PRODUCT: Live URL missing");
        const live = await world.browser.newPage();
        await expect
          .poll(
            async () => {
              await live.goto(url, {
                waitUntil: "domcontentloaded",
                timeout: 30_000,
              });
              return live
                .getByRole("heading", { level: 1 })
                .filter({ hasText: heading })
                .count();
            },
            { timeout: 120_000, interval: 1000 },
          )
          .toBe(1);
        const liveErrors: string[] = [];
        live.on("pageerror", (error) => liveErrors.push(error.name));
        const artifact =
          await release.db.query.deploymentBuildArtifacts.findFirst({
            where: eq(
              schema.deploymentBuildArtifacts.deploymentId,
              parseId("deployment", desired.id),
            ),
          });
        expect(artifact?.checkpointId).toBe(checkpoint.checkpoint.id);
        expect(artifact?.sourceBackupId).toBe(checkpoint.source.id);
        expect(artifact?.descriptor).toMatchObject({
          gitCommitSha: checkpoint.source.gitCommitSha,
          publicUrl: new URL(url).origin,
        });
        const titles = new Set<string>();
        for (const [path, title] of [
          ["/", "Fieldwork — Room for good ideas"],
          ["/about/", "About — Fieldwork"],
          ["/contact/", "Contact — Fieldwork"],
        ]) {
          if (!path || !title) throw new Error("FIXTURE: missing route");
          const response = await live.goto(new URL(path, url).href, {
            waitUntil: "domcontentloaded",
          });
          expect(response?.status()).toBe(200);
          if (!response) throw new Error("PRODUCT: missing Live HTML response");
          const html = await response.text();
          expect(/<astro-island\b/.test(html)).toBe(false);
          const scripts = await live.locator("script").evaluateAll((nodes) =>
            nodes.map((node) => ({
              src: node.getAttribute("src") ?? "",
              inline: Boolean(node.textContent?.trim()),
              beacon: node.hasAttribute("data-cf-beacon"),
              type: node.getAttribute("type") ?? "",
              integrity: node.getAttribute("integrity") ?? "",
              crossOrigin: node.getAttribute("crossorigin") ?? "",
            })),
          );
          expect(scripts.length).toBeLessThanOrEqual(1);
          expect(scripts.every(isEdgeAnalyticsScript)).toBe(true);
          await browserExpect(live.locator("html")).toHaveAttribute(
            "lang",
            "en",
          );
          await browserExpect(live).toHaveTitle(title);
          titles.add(await live.title());
          const description = await live
            .locator('meta[name="description"]')
            .getAttribute("content");
          if (!description) throw new Error("PRODUCT: description missing");
          expect(description.length).toBeGreaterThan(20);
          const canonical = new URL(path, url).href;
          await browserExpect(
            live.locator('link[rel="canonical"]'),
          ).toHaveAttribute("href", canonical);
          for (const [attribute, value] of [
            ["title", title],
            ["description", description],
            ["url", canonical],
            ["image", new URL("/og-default.png", url).href],
          ]) {
            await browserExpect(
              live.locator(`meta[property="og:${attribute}"]`),
            ).toHaveAttribute("content", value ?? "");
          }
          await browserExpect(
            live.locator('meta[name="twitter:card"]'),
          ).toHaveAttribute("content", "summary_large_image");
          await browserExpect(
            live.locator('meta[name="twitter:image"]'),
          ).toHaveAttribute("content", new URL("/og-default.png", url).href);
          await browserExpect(
            live.locator('meta[name="twitter:title"]'),
          ).toHaveAttribute("content", title);
          await browserExpect(
            live.locator('meta[name="twitter:description"]'),
          ).toHaveAttribute("content", description);
          await browserExpect(live.getByRole("main")).toBeVisible();
          expect(await live.getByRole("heading", { level: 1 }).count()).toBe(1);
        }
        expect(titles.size).toBe(3);
        expect(
          await (await live.request.get(new URL("/health", url).href)).json(),
        ).toEqual({ status: "ok" });
        const robots = await live.request.get(new URL("/robots.txt", url).href);
        expect(robots.status()).toBe(200);
        expect(await robots.text()).toBe(
          `User-agent: *\nAllow: /\nSitemap: ${new URL("/sitemap-index.xml", url).href}\n`,
        );
        const index = await live.request.get(
          new URL("/sitemap-index.xml", url).href,
        );
        expect(index.status()).toBe(200);
        expect(await index.text()).toContain(
          new URL("/sitemap-0.xml", url).href,
        );
        const sitemap = await live.request.get(
          new URL("/sitemap-0.xml", url).href,
        );
        expect(sitemap.status()).toBe(200);
        const xml = await sitemap.text();
        for (const path of ["/", "/about/", "/contact/"])
          expect(xml).toContain(`<loc>${new URL(path, url).href}</loc>`);
        expect(xml).not.toContain(working);
        for (const path of ["/favicon.svg", "/og-default.png"])
          expect(
            (await live.request.get(new URL(path, url).href)).status(),
          ).toBe(200);
        await live.goto(url, { waitUntil: "domcontentloaded" });
        const image = live.getByRole("img", {
          name: "An abstract sun above layered green and terracotta hills",
        });
        await image.scrollIntoViewIfNeeded();
        await browserExpect
          .poll(() =>
            image.evaluate(
              (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
            ),
          )
          .toBe(true);
        await browserExpect(image).toHaveAttribute("width", "1200");
        await browserExpect(image).toHaveAttribute("height", "630");
        expect(await image.getAttribute("srcset")).toMatch(/480w.*800w.*1200w/);
        expect(
          (
            await live.request.get(
              new URL((await image.getAttribute("src")) ?? "", url).href,
            )
          ).status(),
        ).toBe(200);
        const css = await live
          .locator('link[rel="stylesheet"]')
          .first()
          .getAttribute("href");
        if (!css) throw new Error("PRODUCT: stylesheet missing");
        expect((await live.request.get(new URL(css, url).href)).status()).toBe(
          200,
        );
        // Measure actual rendered foreground/background, including muted text and links.
        const contrast = await live.evaluate(() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("No color context");
          const luminance = (color: string) => {
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            const channels = Array.from(context.getImageData(0, 0, 1, 1).data)
              .slice(0, 3)
              .map((channel) => {
                const value = channel / 255;
                return value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4;
              });
            return channels.reduce(
              (sum, value, index) =>
                sum + value * ([0.2126, 0.7152, 0.0722][index] ?? 0),
              0,
            );
          };
          const background = luminance(
            getComputedStyle(document.body).backgroundColor,
          );
          return ["h1", ".lead", ".eyebrow", ".text-link", "nav a"].map(
            (selector) => {
              const element = document.querySelector(selector);
              if (!element) throw new Error("Missing contrast sample");
              const foreground = luminance(getComputedStyle(element).color);
              return (
                (Math.max(foreground, background) + 0.05) /
                (Math.min(foreground, background) + 0.05)
              );
            },
          );
        });
        for (const ratio of contrast) expect(ratio).toBeGreaterThanOrEqual(4.5);
        for (const width of [1280, 320]) {
          await live.setViewportSize({ width, height: 800 });
          await live.goto(url, { waitUntil: "domcontentloaded" });
          expect(
            await live.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
          ).toBe(true);
          await live.keyboard.press("Tab");
          await browserExpect(
            live.getByRole("link", { name: "Skip to content" }),
          ).toBeFocused();
          await live.keyboard.press("Enter");
          await browserExpect(live.getByRole("main")).toBeFocused();
          const about = live
            .getByRole("navigation", { name: "Main navigation" })
            .getByRole("link", { name: "About", exact: true });
          await about.focus();
          await live.keyboard.press("Enter");
          await browserExpect(live).toHaveTitle("About — Fieldwork");
        }
        expect(liveErrors).toEqual([]);
        console.info(
          "WEBSITE_ACCEPTANCE",
          JSON.stringify({
            runId,
            projectId: project.id,
            deploymentId: desired.id,
            sourceRef: WEBSITE_SOURCE_REF,
            initialSha: WEBSITE_INITIAL_SHA,
            checkpointSha: checkpoint.source.gitCommitSha,
            passed: true,
          }),
        );
      }
    } catch (error) {
      primary = error;
      console.error(
        "WEBSITE_FAILURE",
        JSON.stringify({
          runId,
          phase,
          projectId: projects[0]?.id,
          ...failureEvidence(error),
        }),
      );
    } finally {
      failures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "CLEANUP: retained unresolved ownership",
      );
    if (primary instanceof Error && primary.name === "AssertionError")
      throw primary;
    if (primary)
      throw new Error(`WEBSITE: failed at ${phase}; external details withheld`);
  });
});
