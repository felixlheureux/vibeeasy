import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  cp,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { buildPreviewHost } from "@vibeeasy/contracts";
import { testApplicationMarker } from "../../apps/platform/tests/support/basic-application.js";

const exec = promisify(execFile);

/** Actual Chromium + Vite/Cloudflare plugin in the native development image.
 * HTTP/socket routing only adapts the owned local container to the canonical
 * preview origin. The real dashboard receiver, Vite client and reconnect run.
 */
export async function reviewWorkingAppHmr(page: Page, projectId: string) {
  const config = getEnvironmentConfig("local");
  const dashboard = config.dashboardUrl;
  const origin = `https://${buildPreviewHost(projectId, config.previewDomain, "project-")}`;
  const runId = randomUUID();
  const name = `e2e-working-hmr-${runId}`;
  const checkout = await mkdtemp(join(tmpdir(), "vibeeasy-working-hmr-"));
  const docker = async (...args: string[]) =>
    (
      await exec("docker", args, { timeout: 20_000, maxBuffer: 16_384 })
    ).stdout.trim();
  let receipt: string | undefined;
  let upstream: string | undefined;
  const status = `${dashboard}/api/projects/${projectId}/workspace`;
  const issuance = `${status}/preview-start`;
  let issued = 0;
  let stopped = false;
  let failure: unknown;
  const browserEvidence = new Set<string>();
  let healthStatus: number | null = null;
  page.on("console", (message) => {
    const text = message.text();
    if (text.includes("Mixed Content")) browserEvidence.add("mixed_content");
    if (text.includes("ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS"))
      browserEvidence.add("local_network_access_blocked");
    if (text.includes("Content Security Policy"))
      browserEvidence.add("csp_blocked");
    if (text.includes("ERR_CONNECTION_REFUSED"))
      browserEvidence.add("connection_refused");
    if (text.includes("403")) browserEvidence.add("http_403");
    if (text.includes("[vite] connected"))
      browserEvidence.add("vite_connected");
    if (text.includes("failed to connect to websocket"))
      browserEvidence.add("vite_socket_failed");
  });
  page.on("websocket", (socket) => {
    if (!upstream || new URL(socket.url()).port !== new URL(upstream).port)
      return;
    socket.on("socketerror", () => browserEvidence.add("socket_error"));
    socket.on("framereceived", (event) => {
      if (
        typeof event.payload === "string" &&
        event.payload === '{"type":"connected"}'
      )
        browserEvidence.add("server_connected");
    });
  });
  async function cleanupContainer() {
    if (!receipt) return;
    const ownership = await docker(
      "inspect",
      "--format",
      '{{index .Config.Labels "vibeeasy.test.owner"}}',
      receipt,
    );
    if (ownership !== runId)
      throw new Error("Container cleanup ownership mismatch");
    if (!stopped) await docker("stop", "--time", "5", receipt);
    await docker("rm", "--volumes", receipt);
  }
  async function ready() {
    await expect
      .poll(
        async () => {
          if (!upstream) return false;
          try {
            const response = await fetch(`${upstream}/health`, {
              signal: AbortSignal.timeout(1000),
            });
            healthStatus = response.status;
            return response.ok;
          } catch {
            return false;
          }
        },
        { timeout: 30_000 },
      )
      .toBe(true);
  }
  try {
    await docker("image", "inspect", "vibeeasy-project-sandbox-native:local");
    const portProbe = createServer();
    const fixedPort = await new Promise<number>((resolve, reject) => {
      portProbe.once("error", reject);
      portProbe.listen(0, "127.0.0.1", () => {
        const address = portProbe.address();
        if (!address || typeof address === "string") {
          portProbe.close();
          reject(new Error("Local HMR port unavailable"));
          return;
        }
        portProbe.close((error) =>
          error ? reject(error) : resolve(address.port),
        );
      });
    });
    await cp(
      fileURLToPath(new URL("../../templates/basic/", import.meta.url)),
      checkout,
      {
        recursive: true,
        filter: (path) => !/\/(node_modules|dist|\.wrangler)(\/|$)/.test(path),
      },
    );
    await writeFile(
      join(checkout, "src/client/App.tsx"),
      testApplicationMarker,
    );
    receipt = await docker(
      "run",
      "--detach",
      "--name",
      name,
      "--label",
      `vibeeasy.test.owner=${runId}`,
      "--publish",
      // Docker reallocates an ephemeral host port on stop/start. Keep the real
      // Vite client URL stable. A bind race fails Docker admission, without retry.
      `127.0.0.1:${fixedPort}:5173`,
      "--mount",
      `type=bind,source=${checkout},target=/workspace/project`,
      // Dependencies belong on Linux compute, as they do in Sandbox. Avoid
      // importing thousands of packages across Docker Desktop's host mount.
      "--mount",
      "type=volume,destination=/workspace/project/node_modules,volume-nocopy",
      "--env",
      `VIBEEASY_DASHBOARD_ORIGIN=${new URL(dashboard).origin}`,
      "--env",
      "VIBEEASY_D1_PERSIST_PATH=/workspace/.vibeeasy/d1",
      "--env",
      "WRANGLER_SEND_METRICS=false",
      "--workdir",
      "/workspace/project",
      "--entrypoint",
      "/bin/sh",
      "vibeeasy-project-sandbox-native:local",
      "-c",
      "pnpm install --offline --frozen-lockfile --store-dir /pnpm/store && exec pnpm dev --host 0.0.0.0 --port 5173",
    );
    const port = await docker("port", receipt, "5173/tcp");
    if (!/^127\.0\.0\.1:\d+$/.test(port))
      throw new Error("Unsafe local container port");
    upstream = `http://${port}`;
    // Advertise the owned local Docker port through Vite's supported HMR
    // configuration. Chromium connects a real socket (including vite-ping),
    // so server disappearance cannot be mistaken for a successful handshake.
    // localhost also remains distinct from the dashboard's host-only cookies.
    const viteConfig = join(checkout, "vite.config.ts");
    await writeFile(
      viteConfig,
      (await readFile(viteConfig, "utf8")).replace(
        "server: {",
        `server: { hmr: { host: "localhost", protocol: "ws", clientPort: ${new URL(upstream).port} },`,
      ),
    );
    await ready();
    // The fixture maps a public-looking preview origin to an owned loopback
    // socket. Chromium requires explicit local-network permission for that
    // test-only routing; hosted preview sockets do not target loopback.
    await page.context().grantPermissions(["local-network-access"]);
    await page.route(status, (route) =>
      route.fulfill({
        json: {
          workspace: { status: "ready" },
          preview_start: { status: "available", reason: "none" },
          development_process: { status: "running" },
          preview: { status: "available", reason: "none" },
        },
      }),
    );
    await page.route(issuance, (route) => {
      issued++;
      return route.fulfill({
        json: { preview_url: `${origin}/s/owned-hmr-fixture` },
      });
    });
    await page.route(`${origin}/**`, async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.startsWith("/s/") ? "/" : url.pathname;
      try {
        // Global fetch carries no dashboard context cookies/credentials. The
        // production preview proxy separately owns credential stripping.
        const response = await fetch(`${upstream}${path}${url.search}`, {
          signal: AbortSignal.timeout(5000),
        });
        await route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      } catch {
        await route.fulfill({
          status: 503,
          body: "Owned development fixture unavailable",
        });
      }
    });
    // Record only this fixed protocol in a private test array. Every received
    // payload must be exactly content-free, including during a compiler error.
    await page.addInitScript((expectedOrigin) => {
      const states: unknown[] = [];
      Object.assign(window, { workingHmrStates: states });
      window.addEventListener("message", (event) => {
        if (
          event.origin === expectedOrigin &&
          event.data?.source === "vibeeasy-working-app"
        )
          states.push(event.data);
      });
    }, origin);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start preview", exact: true }),
    ).toBeEnabled();
    expect(issued).toBe(0);
    await page
      .getByRole("button", { name: "Start preview", exact: true })
      .click();
    const iframe = page.locator('iframe[title="Working app"]');
    const frame = page.frameLocator('iframe[title="Working app"]');
    await expect(frame.locator("#e2e-marker")).toHaveText(
      "VIBEEASY_E2E_INITIAL",
    );
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    const element = await iframe.elementHandle();
    const documentIdentity = await frame.locator("body").evaluate(() => {
      const value = crypto.randomUUID();
      Object.assign(window, { workingHmrDocument: value });
      return value;
    });
    const states = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              workingHmrStates: {
                source: string;
                version: number;
                state: string;
              }[];
            }
          ).workingHmrStates,
      );
    // Initial ws:connect can precede bridge module registration. Independently
    // observe the real socket and retain Task-263 document readiness as baseline.
    await expect.poll(() => browserEvidence.has("server_connected")).toBe(true);
    const entry = join(checkout, "src/client/App.tsx");
    const source = await readFile(entry, "utf8");
    await writeFile(
      entry,
      source.replace("VIBEEASY_E2E_INITIAL", "VIBEEASY_264_HMR"),
    );
    await expect(frame.locator("#e2e-marker")).toHaveText("VIBEEASY_264_HMR");
    await expect
      .poll(async () => (await states()).map((item) => item.state))
      .toContain("updating");
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    expect(
      await frame
        .locator("body")
        .evaluate(
          () =>
            (window as unknown as { workingHmrDocument: string })
              .workingHmrDocument,
        ),
    ).toBe(documentIdentity);
    expect(
      await element?.evaluate(
        (node) =>
          node === document.querySelector('iframe[title="Working app"]'),
      ),
    ).toBe(true);

    await writeFile(entry, `${source}\nconst = "PRIVATE_COMPILE_FIXTURE";\n`);
    await expect(
      page.getByText("Needs attention", { exact: true }),
    ).toBeVisible();
    expect(await page.locator("body").innerText()).not.toContain(
      "PRIVATE_COMPILE_FIXTURE",
    );
    for (const message of await states()) {
      expect(Object.keys(message).sort()).toEqual([
        "source",
        "state",
        "version",
      ]);
      expect(message).toEqual({
        source: "vibeeasy-working-app",
        version: 1,
        state: expect.stringMatching(
          /^(connected|updating|reconnecting|error)$/,
        ),
      });
    }
    await writeFile(entry, source);
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await expect(frame.locator("#e2e-marker")).toHaveText(
      "VIBEEASY_E2E_INITIAL",
    );
    console.log(
      "Working HMR: native-image Chromium connect/update/compiler-error recovery passed.",
    );
    stopped = true;
    await docker("stop", "--time", "5", receipt);
    await expect(
      page.getByText("Reconnecting…", { exact: true }),
    ).toBeVisible();
    await expect(frame.locator("#e2e-marker")).toHaveText(
      "VIBEEASY_E2E_INITIAL",
    );
    expect(
      await element?.evaluate(
        (node) =>
          node === document.querySelector('iframe[title="Working app"]'),
      ),
    ).toBe(true);
    await docker("start", receipt);
    stopped = false;
    await ready();
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(frame.locator("#e2e-marker")).toHaveText(
      "VIBEEASY_E2E_INITIAL",
    );
    expect(
      await frame
        .locator("body")
        .evaluate(
          () =>
            (window as unknown as { workingHmrDocument?: string })
              .workingHmrDocument,
        ),
    ).not.toBe(documentIdentity);
    expect(
      await element?.evaluate(
        (node) =>
          node === document.querySelector('iframe[title="Working app"]'),
      ),
    ).toBe(true);
    expect(issued).toBe(1);
    await expect
      .poll(async () => (await states()).map((item) => item.state))
      .toContain("reconnecting");
    await docker("exec", receipt, "pnpm", "exec", "vite", "build");
    async function verifyProduction(directory: string) {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) await verifyProduction(path);
        else
          expect(await readFile(path, "utf8")).not.toMatch(
            /vibeeasy-working-app|parent\.postMessage|vite:ws:|VIBEEASY_DASHBOARD_ORIGIN/,
          );
      }
    }
    await verifyProduction(join(checkout, "dist"));
    console.log(
      "Working HMR: native-image Chromium connect/update/error/disconnect/reconnect passed; one iframe and capability; Vite owns document reload on reconnect.",
    );
  } catch (error) {
    failure = error;
    if (receipt) {
      try {
        const logs = await exec("docker", ["logs", "--tail", "30", receipt], {
          timeout: 20_000,
          maxBuffer: 16_384,
        });
        await writeFile(
          "/tmp/vibeeasy-264-native-failure.log",
          logs.stdout + logs.stderr,
        );
      } catch {
        /* Preserve the original failure if diagnostic capture fails. */
      }
    }
    throw error;
  } finally {
    console.log("Working HMR browser evidence:", [...browserEvidence]);
    console.log("Working HMR last health status:", healthStatus);
    await page.unroute(status);
    await page.unroute(issuance);
    await page.unroute(`${origin}/**`);
    await cleanupContainer().catch((error: unknown) =>
      Promise.reject(
        failure
          ? new AggregateError(
              [failure, error],
              "HMR proof and owned cleanup failed",
            )
          : error,
      ),
    );
    await rm(checkout, { recursive: true, force: true });
  }
}
