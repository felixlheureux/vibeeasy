import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, expect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { build } from "esbuild";
import { preview } from "vite";
import { uiAssets } from "../../auth/src/ui-assets.gen.js";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";
import {
  reviewCompiledTheme,
  reviewElementTokens,
} from "./design-accessibility-browser.js";

// Explicit compiled presentation proof, with synthetic HTTP outcomes only.
// Native POST/Auth/PostgreSQL semantics remain in test:auth:browser.
const panel = fileURLToPath(new URL("../", import.meta.url));
const evidence = "/tmp/vibeeasy-task-379";
await mkdir(evidence, { recursive: true });
const consentEvidence = "/tmp/vibeeasy-task-380";
await mkdir(consentEvidence, { recursive: true });
const consentPermissions = [
  "View your Projects (projects:read)",
  "Create and manage your Projects (projects:write)",
  "Read Project source and development state (workspace:read)",
  "Edit and checkpoint Project source (workspace:write)",
  "Run commands in your Project workspace (workspace:exec)",
  "Deploy your Projects (deployments:write)",
  "Keep access when you are away (offline_access)",
];
type ConsentDetails = Parameters<
  typeof import("../../auth/src/presentation.js").consentMarkup
>[0];
const consentCases: (Pick<
  ConsentDetails,
  "clientName" | "clientDomain" | "redirectHost" | "redirectIsLoopback"
> & { path: string })[] = [
  {
    path: "/consent",
    clientName: "Synthetic assistant",
    redirectHost: "localhost",
    redirectIsLoopback: true,
  },
  {
    path: "/consent-publisher",
    clientName: "Synthetic assistant",
    clientDomain: "publisher.example.invalid",
    redirectHost: "destination.example.invalid",
    redirectIsLoopback: false,
  },
  {
    path: "/consent-long",
    clientName: '<script>"助手" & synthetic assistant</script>'.repeat(4),
    clientDomain: `long-${"publisher".repeat(18)}.example.invalid`,
    redirectHost: `long-${"destination".repeat(18)}.example.invalid`,
    redirectIsLoopback: true,
  },
];
const query = "client_context=synthetic-one&client_context=synthetic-two";
const bundleDirectory = await mkdtemp(join(tmpdir(), "vibeeasy-human-auth-"));
const bundlePath = join(bundleDirectory, "presentation.mjs");
await build({
  entryPoints: [
    fileURLToPath(new URL("../../auth/src/presentation.tsx", import.meta.url)),
  ],
  outfile: bundlePath,
  bundle: true,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  banner: {
    js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(fileURLToPath(new URL("../../../package.json", import.meta.url)))});`,
  },
});
const {
  consentMarkup,
  credentialPage,
  page: nativePage,
} = (await import(
  pathToFileURL(bundlePath).href
)) as typeof import("../../auth/src/presentation.js");
const native = createServer(async (incoming, outgoing) => {
  const url = new URL(incoming.url ?? "/", "http://localhost");
  const asset = uiAssets[url.pathname];
  if (asset) {
    outgoing.writeHead(200, { "Content-Type": asset.type });
    outgoing.end(Buffer.from(asset.base64, "base64"));
    return;
  }
  if (url.pathname === "/transition") {
    const response = nativePage("Opening sign in", "", "/sign-in");
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    // Keep the synthetic transition visible to inspect its real inline styles.
    outgoing.end(
      (await response.text()).replace(/<meta http-equiv="refresh"[^>]*>/, ""),
    );
    return;
  }
  const consentCase = consentCases.find((item) => item.path === url.pathname);
  const response = consentCase
    ? nativePage(
        "Authorize access",
        consentMarkup(
          {
            clientId: "synthetic-client",
            ...consentCase,
            redirectUri: "http://localhost/callback",
            scope: consentPermissions,
          },
          consentPermissions,
          "synthetic-handle",
          { email: "synthetic@example.invalid", binding: "synthetic-binding" },
        ),
      )
    : credentialPage({
        signup: url.pathname === "/sign-up",
        authenticated: url.pathname === "/continue",
        accountEmail: "synthetic@example.invalid",
        error: url.searchParams.has("error"),
        ...(url.searchParams.has("provider")
          ? { provider: "Apple" as const }
          : {}),
        query,
      });
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  outgoing.end(await response.text());
});
let product: Awaited<ReturnType<typeof preview>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
async function reviewDashboardBrand(page: Page, dark: boolean) {
  const wordmark = page.getByRole("img", { name: "VibeEasy", exact: true });
  await expect(wordmark).toHaveCount(1);
  await expect(wordmark).toHaveAttribute(
    "src",
    dark ? "/vibe-easy-logo-text-dark.webp" : "/vibe-easy-logo-text.webp",
  );
  expect((await wordmark.boundingBox())?.width).toBe(96);
  await expect(page.locator('img[src="/vibeeasy-logo.webp"]')).toHaveCount(0);
}

async function geometry(page: Page, systemAppearance = false) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.locator("form")).toHaveCount(
    new URL(page.url()).pathname === "/continue" ? 2 : 1,
  );
  await expect(page.locator('a[href^="#"]')).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      const ids = Array.from(
        document.querySelectorAll("[id]"),
        (node) => node.id,
      );
      return ids.length === new Set(ids).size;
    }),
  ).toBe(true);
  await reviewCompiledTheme(page, systemAppearance);
}
try {
  await new Promise<void>((resolve, reject) => {
    native.once("error", reject);
    native.listen(0, "127.0.0.1", resolve);
  });
  const nativeOrigin = `http://127.0.0.1:${(native.address() as AddressInfo).port}`;
  product = await preview({
    configFile: false,
    root: panel,
    build: { outDir: "dist/client" },
    preview: {
      host: "127.0.0.1",
      port: 0,
      strictPort: true,
      headers: {
        "Content-Security-Policy": dashboardAssetContentSecurityPolicy(
          getEnvironmentConfig("local").previewDomain,
        ),
      },
    },
  });
  const productUrl = product.resolvedUrls?.local[0];
  if (!productUrl) throw new Error("Missing owned dashboard address");
  const productOrigin = new URL(productUrl).origin;
  browser = await chromium.launch({ headless: true });
  const nativeContext = await browser.newContext({ javaScriptEnabled: false });
  const nativeScreen = await nativeContext.newPage();
  const external: string[] = [];
  await nativeContext.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin !== nativeOrigin) {
      external.push("external request");
      return route.abort();
    }
    return route.continue();
  });
  await nativeScreen.goto(`${nativeOrigin}/transition`);
  for (const colorScheme of ["light", "dark"] as const) {
    await nativeScreen.emulateMedia({ colorScheme });
    await reviewCompiledTheme(nativeScreen, true);
    const loader = nativeScreen.locator("img.logo-loader");
    await expect(loader).toHaveAttribute("src", "/vibeeasy-icon.png");
    await expect(loader).toHaveJSProperty("naturalWidth", 256);
    expect(await loader.boundingBox()).toMatchObject({ width: 48, height: 48 });
    await expect(loader).toHaveCSS("animation-name", "logo-loader-fade");
    await expect(nativeScreen.locator("script")).toHaveCount(0);
  }
  await nativeScreen.emulateMedia({ reducedMotion: "reduce" });
  await expect(nativeScreen.locator("img.logo-loader")).toHaveCSS(
    "animation-name",
    "none",
  );
  await nativeScreen.emulateMedia({ reducedMotion: "no-preference" });
  for (const width of [1440, 375, 320, 640]) {
    await nativeScreen.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      for (const path of [
        "/sign-in",
        "/sign-up",
        "/sign-up?error",
        "/sign-in?provider",
        "/continue",
        ...consentCases.map((item) => item.path),
      ]) {
        const response = await nativeScreen.goto(`${nativeOrigin}${path}`);
        expect(response?.headers()["content-security-policy"]).toContain(
          "default-src 'none'",
        );
        await nativeScreen.emulateMedia({
          colorScheme: dark ? "dark" : "light",
        });
        await expect(nativeScreen.locator("script")).toHaveCount(0);
        await geometry(nativeScreen, true);
        if (path !== "/continue")
          await reviewDashboardBrand(nativeScreen, dark);
        const consentCase = consentCases.find((item) => item.path === path);
        if (consentCase) {
          await expect(nativeScreen.locator("dd")).toHaveText([
            consentCase.clientName,
            ...(consentCase.clientDomain ? [consentCase.clientDomain] : []),
            consentCase.redirectHost,
          ]);
          await expect(
            nativeScreen
              .getByRole("region", { name: "Requested permissions" })
              .getByRole("listitem"),
          ).toHaveText(consentPermissions);
          await expect(nativeScreen.getByRole("note")).toHaveCount(
            !consentCase.clientDomain || consentCase.redirectIsLoopback ? 1 : 0,
          );
          if (!consentCase.clientDomain)
            await expect(nativeScreen.getByRole("note")).toContainText(
              "its name is not verified",
            );
          if (consentCase.redirectIsLoopback)
            await expect(nativeScreen.getByRole("note")).toContainText(
              "Continue only if you started signing in from it",
            );
          await nativeScreen.getByRole("link", { name: "VibeEasy" }).focus();
          await nativeScreen.keyboard.press("Tab");
          const switchAccount = nativeScreen.getByRole("button", {
            name: "Use another account",
            exact: true,
          });
          await expect(switchAccount).toBeFocused();
          expect(
            (await switchAccount.boundingBox())?.height,
          ).toBeGreaterThanOrEqual(44);
          await expect(
            nativeScreen.getByRole("region", { name: "Signed-in account" }),
          ).toContainText("synthetic@example.invalid");
          await nativeScreen.keyboard.press("Tab");
          await expect(
            nativeScreen.getByRole("button", { name: "Approve", exact: true }),
          ).toBeFocused();
          await nativeScreen.keyboard.press("Tab");
          const deny = nativeScreen.getByRole("button", {
            name: "Deny",
            exact: true,
          });
          await expect(deny).toBeFocused();
          expect((await deny.boundingBox())?.height).toBeGreaterThanOrEqual(44);
          await reviewElementTokens(
            nativeScreen.getByRole("button", { name: "Approve", exact: true }),
            "primary",
            "primary-foreground",
          );
          if (!consentCase.clientDomain || consentCase.redirectIsLoopback)
            await reviewElementTokens(
              nativeScreen.getByRole("note"),
              "status-warning",
              "status-warning-foreground",
            );
        } else if (path !== "/continue") {
          await expect(nativeScreen.getByLabel("Password")).toHaveAttribute(
            "autocomplete",
            path.startsWith("/sign-up") ? "new-password" : "current-password",
          );
          await nativeScreen.getByLabel("Email").focus();
          await expect(nativeScreen.getByLabel("Email")).toBeFocused();
          await nativeScreen.keyboard.press("Tab");
          await expect(nativeScreen.getByLabel("Password")).toBeFocused();
        }
        await nativeScreen.screenshot({
          path: `${consentCase ? consentEvidence : evidence}/native-${width}-${dark ? "dark" : "light"}-${path.replace(/\W/g, "_")}.png`,
          fullPage: true,
        });
      }
    }
  }
  const decisions: string[] = [];
  await nativeScreen.route(`${nativeOrigin}/consent`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = new URLSearchParams(route.request().postData() ?? "");
    expect(body.get("handle")).toBe("synthetic-handle");
    expect([...body.keys()].sort()).toEqual([
      "account_binding",
      "decision",
      "handle",
    ]);
    expect(body.get("account_binding")).toBe("synthetic-binding");
    const decision = body.get("decision");
    expect(["approve", "deny", "switch"]).toContain(decision);
    decisions.push(decision ?? "");
    await route.fulfill({
      contentType: "text/html",
      body: "<h1>Synthetic decision received</h1>",
    });
  });
  for (const enter of [false, true]) {
    for (const decision of ["Approve", "Deny", "Use another account"]) {
      await nativeScreen.goto(`${nativeOrigin}/consent`);
      const button = nativeScreen.getByRole("button", {
        name: decision,
        exact: true,
      });
      if (enter) await button.press("Enter");
      else await button.click();
      await expect(
        nativeScreen.getByRole("heading", {
          name: "Synthetic decision received",
        }),
      ).toBeVisible();
    }
  }
  expect(decisions).toEqual([
    "approve",
    "deny",
    "switch",
    "approve",
    "deny",
    "switch",
  ]);
  let nativeCalls = 0;
  await nativeScreen.route(`${nativeOrigin}/sign-in`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    nativeCalls++;
    const body = new URLSearchParams(route.request().postData() ?? "");
    expect(body.get("oauth_query")).toBe(query);
    const provider = body.get("provider");
    if (!provider) expect(body.has("email") && body.has("password")).toBe(true);
    const response = credentialPage({
      query,
      error: !provider,
      ...(provider ? { provider: "Apple" } : {}),
    });
    await route.fulfill({
      status: 200,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  for (const enter of [false, true]) {
    await nativeScreen.goto(`${nativeOrigin}/sign-in`);
    await nativeScreen.getByLabel("Email").fill("synthetic@example.invalid");
    await nativeScreen.getByLabel("Password").fill("synthetic password");
    if (enter) await nativeScreen.getByLabel("Password").press("Enter");
    else
      await nativeScreen
        .getByRole("button", { name: "Login", exact: true })
        .click();
    await expect(nativeScreen.getByRole("alert")).toBeVisible();
  }
  await nativeScreen.getByRole("button", { name: "Login with Apple" }).click();
  await expect(nativeScreen.getByRole("status")).toHaveText(
    "Apple login is not available yet.",
  );
  expect(nativeCalls).toBe(3);
  await nativeScreen
    .getByRole("link", { name: "Sign up", exact: true })
    .click();
  expect(
    new URLSearchParams(new URL(nativeScreen.url()).search).getAll(
      "client_context",
    ),
  ).toEqual(["synthetic-one", "synthetic-two"]);
  await nativeContext.close();

  const spaContext = await browser.newContext();
  const spa = await spaContext.newPage();
  const errors: string[] = [];
  spa.on("pageerror", () => errors.push("page error"));
  let calls = 0;
  let mode: "rejected" | "pending" | "unknown" = "rejected";
  let release: (() => void) | undefined;
  await spaContext.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== productOrigin) {
      external.push("external request");
      return route.abort();
    }
    if (url.pathname === "/api/identity")
      return route.fulfill({
        status: mode === "unknown" ? 503 : 401,
        body: "",
      });
    if (/^\/api\/sign-(in|up)$/.test(url.pathname)) {
      calls++;
      if (mode === "pending")
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      if (mode === "unknown") return route.abort("failed");
      return route.fulfill({ status: 400, body: "" });
    }
    if (url.pathname.startsWith("/api/"))
      throw new Error("Public auth requested private data");
    return route.continue();
  });
  try {
    for (const width of [1440, 375, 320, 640]) {
      await spa.setViewportSize({ width, height: 900 });
      for (const dark of [false, true]) {
        await spa.goto(productOrigin);
        await spa.evaluate(
          (dark) =>
            localStorage.setItem(
              "vibeeasy-appearance",
              dark ? "dark" : "light",
            ),
          dark,
        );
        for (const signup of [false, true]) {
          await spa.goto(`${productOrigin}${signup ? "/signup" : "/"}`);
          await expect(
            spa.getByRole("heading", {
              name: signup ? "Create your account" : "Welcome back",
            }),
          ).toBeVisible();
          await geometry(spa);
          await reviewDashboardBrand(spa, dark);
          const submit = spa.getByRole("button", {
            name: signup ? "Create Account" : "Login",
            exact: true,
          });
          const before = calls;
          await submit.click();
          await expect(spa.getByLabel("Email")).toHaveAttribute(
            "aria-invalid",
            "true",
          );
          expect(calls).toBe(before);
          await spa.screenshot({
            path: `${evidence}/spa-${width}-${dark ? "dark" : "light"}-${signup ? "signup" : "signin"}.png`,
            fullPage: true,
          });
          await spa.getByLabel("Email").fill("synthetic@example.invalid");
          await spa.getByLabel("Password").fill("synthetic password");
          await spa.getByLabel("Password").press("Enter");
          await expect(spa.getByRole("alert")).toBeVisible();
          expect(calls).toBe(before + 1);
          await expect(spa.getByLabel("Password")).toHaveValue("");
          await geometry(spa);
        }
      }
    }
    await spa.goto(productOrigin);
    await spa.getByRole("button", { name: "Login with Google" }).click();
    await expect(spa.getByRole("status")).toHaveText(
      "Google login is not available yet.",
    );
    mode = "pending";
    await spa.getByLabel("Email").fill("synthetic@example.invalid");
    await spa.getByLabel("Password").fill("synthetic password");
    const before = calls;
    await spa.getByLabel("Password").press("Enter");
    await expect(
      spa.getByRole("button", { name: "Please wait…" }),
    ).toBeDisabled();
    await spa.getByLabel("Password").press("Enter");
    expect(calls).toBe(before + 1);
    release?.();
    await expect(spa.getByRole("alert")).toBeVisible();
    mode = "unknown";
    await spa.goto(`${productOrigin}/signup`);
    await spa.getByLabel("Email").fill("synthetic@example.invalid");
    await spa.getByLabel("Password").fill("synthetic password");
    await spa
      .getByRole("button", { name: "Create Account", exact: true })
      .click();
    await expect(spa.getByRole("alert")).toContainText(
      "Your session could not be confirmed",
    );
    await expect(
      spa.getByRole("button", { name: "Create Account", exact: true }),
    ).toBeDisabled();
    await expect(
      spa.getByRole("button", { name: "Check session" }),
    ).toBeVisible();
    await spa.getByLabel("Email").clear();
    await spa.screenshot({
      path: `${evidence}/spa-unknown.png`,
      fullPage: true,
    });
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  } finally {
    release?.();
    await spaContext.close();
  }
  console.log(
    "Human auth compiled Chromium passed: native no-JS and SPA width/theme/state matrix, blank-field screenshots, native click/Enter/provider/context, Form invalid/no-request/Enter/pending/unknown, consent facts/warnings/permissions/long-text reflow/native decisions and no external/private requests.",
  );
} finally {
  await browser?.close();
  await rm(bundleDirectory, { recursive: true, force: true });
  native.closeAllConnections();
  await new Promise<void>((resolve) => native.close(() => resolve()));
  if (product) {
    if ("closeAllConnections" in product.httpServer)
      product.httpServer.closeAllConnections();
    await new Promise<void>((resolve) =>
      product?.httpServer.close(() => resolve()),
    );
  }
}
