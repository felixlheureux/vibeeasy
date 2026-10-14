import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { getSanitizedBaseEnv } from "@vibeeasy/config";
import { build } from "esbuild";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";

// Explicit offline artifact proof. Real App boundary/reporter/SDK, synthetic theme
// fault and HTTP identity; no hosted ingestion or deployed symbolication claim.
const panel = fileURLToPath(new URL("../", import.meta.url));
const repository = resolve(panel, "../..");
const directory = await mkdtemp(join(tmpdir(), "vibeeasy-dashboard-sentry-"));
const artifact = join(directory, "index-proof.js");
const cli = join(repository, "node_modules/.bin/sentry-cli");
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const server = createServer(async (request, response) => {
  if (request.url === "/assets/index-proof.js") {
    response.setHeader("Content-Type", "text/javascript");
    response.end(await readFile(artifact));
  } else if (request.url === "/api/identity") {
    response.writeHead(401).end();
  } else {
    response.setHeader(
      "Content-Security-Policy",
      dashboardAssetContentSecurityPolicy("preview.localhost").replace(
        "connect-src 'self'",
        "connect-src 'self' https://o1.ingest.sentry.io",
      ),
    );
    response.setHeader("Content-Type", "text/html");
    response.end(
      '<div id="root"></div><script type="module" src="/assets/index-proof.js"></script>',
    );
  }
});
try {
  await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import { App } from './src/app/app';
import { initializeBrowserReporting } from './src/lib/errors/report';
initializeBrowserReporting();
createRoot(document.getElementById('root')).render(createElement(App));`,
      resolveDir: panel,
      sourcefile: "dashboard-sentry-fixture.tsx",
      loader: "tsx",
    },
    outfile: artifact,
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify: true,
    sourcemap: "external",
    tsconfig: join(panel, "tsconfig.json"),
    define: {
      "process.env.NODE_ENV": '"production"',
      __VIBEEASY_SENTRY_CONFIG__: JSON.stringify({
        dsn: "https://public@o1.ingest.sentry.io/3",
        release: "a".repeat(40),
        environment: "test",
        ingestion: "https://o1.ingest.sentry.io",
      }),
      __VIBEEASY_MCP_RESOURCE_URL__: '"https://platform.invalid/mcp"',
      __VIBEEASY_PREVIEW_BASE_HOST__: '"preview.localhost"',
      __VIBEEASY_PREVIEW_HOST_PREFIX__: '"prj-"',
    },
    plugins: [
      {
        name: "owned-theme-fault",
        setup(builder) {
          builder.onResolve({ filter: /^next-themes$/ }, () => ({
            path: "theme-fault",
            namespace: "fixture",
          }));
          builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: `export function ThemeProvider({children}) {
  if (!window.recovered) throw new TypeError('Compiled dashboard theme failed password=artifact-canary', {cause:new Error('Theme state unavailable')});
  return children;
}
export function useTheme() { return { theme:'light', setTheme(){} }; }`,
            loader: "js",
          }));
        },
      },
    ],
  });
  execFileSync(cli, ["sourcemaps", "inject", directory], {
    env: getSanitizedBaseEnv(),
    stdio: "pipe",
  });
  const map = JSON.parse(await readFile(`${artifact}.map`, "utf8"));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing owned server address");
  const origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const envelopes: string[] = [];
  const unhandled: string[] = [];
  page.on("pageerror", (error) => unhandled.push(error.message));
  await page.route("https://o1.ingest.sentry.io/**", async (route) => {
    envelopes.push(route.request().postData() ?? "");
    expect(route.request().headers()).not.toHaveProperty("cookie");
    expect(route.request().headers()).not.toHaveProperty("referer");
    await route.fulfill({ status: 200, body: "{}" });
  });
  await page.goto(origin);
  await expect(
    page.getByRole("heading", { name: "The control panel could not render" }),
  ).toBeVisible();
  await expect.poll(() => envelopes.length).toBe(1);
  const event = JSON.parse(envelopes[0]?.split("\n")[2] ?? "{}");
  expect(
    event.exception.values.map((value: { value: string }) => value.value),
  ).toEqual([
    "Theme state unavailable",
    "Compiled dashboard theme failed password=[REDACTED]",
  ]);
  expect(event.tags.boundary).toBe("app");
  expect(event.release).toBe("a".repeat(40));
  expect(envelopes.join("")).not.toContain("artifact-canary");
  expect(event.debug_meta.images).toContainEqual({
    type: "sourcemap",
    code_file: `${origin}/assets/index-proof.js`,
    debug_id: map.debug_id ?? map.debugId,
  });
  const frame = event.exception.values.at(-1).stacktrace.frames.at(-1);
  expect(frame.filename).toBe(`${origin}/assets/index-proof.js`);
  expect(frame.function).toBeTruthy();
  const resolved = execFileSync(
    cli,
    [
      "sourcemaps",
      "resolve",
      `${artifact}.map`,
      "--line",
      String(frame.lineno),
      "--column",
      String(frame.colno - 1),
    ],
    { env: getSanitizedBaseEnv(), encoding: "utf8" },
  );
  expect(resolved).toContain("theme-fault");
  await page.evaluate(() => {
    Object.assign(window, { recovered: true });
  });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  expect(envelopes).toHaveLength(1);
  expect(unhandled).toEqual([]);
  console.log(
    `Dashboard compiled App boundary passed: linked messages, credential redaction, one SDK envelope, recovery; debug ID ${map.debug_id ?? map.debugId}, compiled ${frame.lineno}:${frame.colno} resolves to owned theme fixture. Hosted symbolication remains Task448.`,
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  if (server.listening)
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  await rm(directory, { recursive: true, force: true });
}
