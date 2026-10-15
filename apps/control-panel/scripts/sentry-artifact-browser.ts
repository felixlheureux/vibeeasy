import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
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
const compiledAssets = join(panel, "dist/client/assets");
const stylesheet = (await readdir(compiledAssets)).find((name) =>
  /^index-[a-zA-Z0-9_-]+\.css$/.test(name),
);
if (!stylesheet)
  throw new Error("Build the dashboard before the compiled presentation proof");
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const server = createServer(async (request, response) => {
  if (request.url === "/assets/index-proof.js") {
    response.setHeader("Content-Type", "text/javascript");
    response.end(await readFile(artifact));
  } else if (request.url === "/assets/style.css") {
    response.setHeader("Content-Type", "text/css");
    response.end(await readFile(join(compiledAssets, stylesheet)));
  } else if (/^\/assets\/[a-zA-Z0-9_.-]+\.woff2$/.test(request.url ?? "")) {
    response.setHeader("Content-Type", "font/woff2");
    response.end(
      await readFile(
        join(compiledAssets, (request.url ?? "").slice("/assets/".length)),
      ),
    );
  } else if (request.url === "/api/identity") {
    response.writeHead(401).end();
  } else {
    response.setHeader(
      "Content-Security-Policy",
      dashboardAssetContentSecurityPolicy().replace(
        "connect-src 'self'",
        "connect-src 'self' https://o1.ingest.sentry.io",
      ),
    );
    response.setHeader("Content-Type", "text/html");
    response.end(
      '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/style.css"><div id="root"></div><script type="module" src="/assets/index-proof.js"></script>',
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
  // Existing compiled App + real Query/reporting owner, synthetic private API fixtures.
  await page.route(`${origin}/api/identity`, (route) =>
    route.fulfill({
      json: { authenticated: true, accountScope: "a".repeat(64) },
    }),
  );
  let apiState = "contract";
  let reads = 0;
  await page.route(`${origin}/api/projects*`, (route) => {
    reads++;
    if (apiState === "contract")
      return route.fulfill({ json: { data: "api-body-canary" } });
    if (apiState === "server")
      return route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        json: {
          type: "about:blank",
          status: 409,
          code: "workspace.outcome_unknown",
          title: "Unknown outcome",
          detail: "Inspect current state.",
          retry: "inspect_first",
          error_id: "server-occurrence",
          explanation: {
            causes: [
              { message: "The execution outcome could not be confirmed." },
            ],
            incomplete: false,
          },
        },
      });
    return route.fulfill({
      json: {
        object: "list",
        data: [],
        has_more: false,
        next_cursor: null,
        url: "/v1/projects",
      },
    });
  });
  await page.addInitScript(() => {
    Object.assign(window, { recovered: true });
  });
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    apiState = "contract";
    const before = envelopes.length;
    await page.goto(origin);
    await expect(
      page.getByText("The server response could not be verified."),
    ).toBeVisible();
    await expect.poll(() => envelopes.length).toBe(before + 1);
    const apiEvent = JSON.parse(envelopes.at(-1)?.split("\n")[2] ?? "{}");
    expect(apiEvent.tags.boundary).toBe("query");
    expect(apiEvent.tags.api_stage).toBe("response.schema");
    expect(JSON.stringify(apiEvent)).toContain("invalid_type at data");
    expect(JSON.stringify(apiEvent)).not.toContain("api-body-canary");
    expect(apiEvent.debug_meta.images).toContainEqual({
      type: "sourcemap",
      code_file: `${origin}/assets/index-proof.js`,
      debug_id: map.debug_id ?? map.debugId,
    });
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    for (
      let tab = 0;
      tab < 24 &&
      !(await retry.evaluate((el) => document.activeElement === el));
      tab++
    )
      await page.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    apiState = "success";
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("The server response could not be verified."),
    ).toHaveCount(0);
    apiState = "server";
    const beforeServer = envelopes.length;
    await page.goto(origin);
    await expect(page.getByText("server-occurrence")).toBeVisible();
    await expect(
      page.getByText("The execution outcome could not be confirmed."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Try again", exact: true }),
    ).toHaveCount(0);
    expect(envelopes).toHaveLength(beforeServer);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(await page.locator("body").innerText()).not.toContain(
      "api-body-canary",
    );
  }
  expect(reads).toBe(6);
  expect(unhandled).toEqual([]);
  console.log(
    "Dashboard compiled API/Query proof passed: two viewport recoveries, keyboard retry, inspect-first server reference, one terminal SDK envelope per invalid response, source-map debug ID, no response values.",
  );
  console.log(
    `Dashboard compiled App boundary passed: linked messages, credential redaction, one SDK envelope, recovery; debug ID ${map.debug_id ?? map.debugId}, compiled ${frame.lineno}:${frame.colno} resolves to owned theme fixture. Matching hosted evidence remains Task470.`,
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
