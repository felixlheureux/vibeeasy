import { createHash } from "node:crypto";
import {
  copyFile,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { constants, zstdCompressSync } from "node:zlib";
import { chromium, expect } from "@playwright/test";
import { pack } from "it-tar";
import { build, type Plugin } from "vite";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";
import type { run } from "../test/source-download-browser/main.js";

declare global {
  interface Window {
    runCheckpointCodec: typeof run;
  }
}

// Explicit local compiled codec proof; no Auth/provider/session fixtures.
const panel = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "vibeeasy-source-codec-"));
let server: ReturnType<typeof createServer> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  const faultPlugin = (): Plugin => ({
    name: "owned-source-codec-fault",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/source-download/convert.ts")) return;
      return {
        code: code.replace(
          "await writer.add(",
          `if (self.name === "owned-codec-fault") throw new TypeError("source/path-canary token=source-secret-canary", { cause: new RangeError("archive-content-canary") });
      await writer.add(`,
        ),
        map: null,
      };
    },
  });
  await build({
    configFile: false,
    resolve: { alias: { "@": join(panel, "src") } },
    worker: { plugins: () => [faultPlugin()] },
    root: join(panel, "test/source-download-browser"),
    build: {
      outDir: directory,
      emptyOutDir: true,
      target: "es2022",
      sourcemap: true,
    },
  });
  const checkpoint = await readFile(
    join(panel, "test/fixtures/source-download/checkpoint.tar.zst"),
  );
  await copyFile(
    join(panel, "test/fixtures/source-download/checkpoint.tar.zst"),
    join(directory, "checkpoint.tar.zst"),
  );
  const unsafeChunks: Uint8Array[] = [];
  for await (const chunk of pack()([
    {
      header: { name: "../archive-path-canary", mode: 0o644 },
      body: new TextEncoder().encode("archive-content-canary"),
    },
  ]))
    unsafeChunks.push(chunk);
  const unsupportedChunks: Uint8Array[] = [];
  for await (const chunk of pack()([
    {
      header: { name: "unsupported-source-canary", type: "fifo", mode: 0o644 },
    },
  ]))
    unsupportedChunks.push(chunk);
  const rejectedFixtures = [
    {
      name: "unsupported",
      bytes: zstdCompressSync(Buffer.concat(unsupportedChunks)),
      code: "unsupported_archive",
    },
    {
      name: "unsafe",
      bytes: zstdCompressSync(Buffer.concat(unsafeChunks)),
      code: "unsafe_archive",
    },
    {
      name: "invalid",
      bytes: new Uint8Array([1, 2, 3]),
      code: "invalid_archive",
    },
    {
      name: "window",
      bytes: new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0, 0xf8, 1, 0, 0]),
      code: "limit",
    },
  ];
  for (const fixture of rejectedFixtures)
    await writeFile(join(directory, `${fixture.name}.tar.zst`), fixture.bytes);
  // Near-ceiling 28 MiB source; ordinary repeated binary/text data, within the
  // 32 MiB expanded cap, and a large file just below the 8 MiB per-entry cap.
  const chunks: Uint8Array[] = [];
  const body = new Uint8Array(7 * 1024 * 1024);
  for (let i = 0; i < body.length; i++) body[i] = i % 251;
  for await (const chunk of pack()(
    Array.from({ length: 4 }, (_, i) => ({
      header: { name: `source-${i}.bin`, mode: 0o644 },
      body,
    })),
  ))
    chunks.push(chunk);
  const large = zstdCompressSync(Buffer.concat(chunks), {
    params: { [constants.ZSTD_c_contentSizeFlag]: 0 },
  });
  await writeFile(join(directory, "large.tar.zst"), large);
  console.info(
    `Compiled source codec assets: ${JSON.stringify(await Promise.all((await readdir(join(directory, "assets"))).map(async (name) => ({ name, bytes: (await stat(join(directory, "assets", name))).size }))))}`,
  );
  server = createServer(async (request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    if (
      path.includes("..") ||
      !/^\/(?:index.html|assets\/[a-zA-Z0-9_.-]+|(?:checkpoint|large|unsafe|invalid|window|unsupported).tar.zst)?$/.test(
        path,
      )
    ) {
      response.writeHead(404).end();
      return;
    }
    try {
      const bytes = await readFile(
        join(directory, path === "/" ? "index.html" : path.slice(1)),
      );
      response.writeHead(200, {
        "Content-Type": path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".zst")
            ? "application/octet-stream"
            : "text/html",
        "Content-Length": bytes.length,
        "Content-Security-Policy": dashboardAssetContentSecurityPolicy(),
        "Cache-Control": "no-store",
      });
      response.end(bytes);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  browser = await chromium.launch();
  const root = await browser.newBrowserCDPSession();
  const samples: { usedSize: number; backingStorageSize: number }[] = [];
  const sessions = new Set<string>();
  let messageId = 0;
  root.on("Target.targetCreated", ({ targetInfo }) => {
    if (targetInfo.type !== "worker") return;
    void root
      .send("Target.attachToTarget", {
        targetId: targetInfo.targetId,
        flatten: false,
      })
      .then(({ sessionId }) => sessions.add(sessionId))
      .catch(() => {});
  });
  root.on("Target.receivedMessageFromTarget", ({ message }) => {
    const value = JSON.parse(message);
    if (value.result?.usedSize !== undefined)
      samples.push({
        usedSize: value.result.usedSize,
        backingStorageSize: value.result.backingStorageSize ?? 0,
      });
  });
  root.on("Target.detachedFromTarget", ({ sessionId }) =>
    sessions.delete(sessionId),
  );
  await root.send("Target.setDiscoverTargets", { discover: true });
  const sampler = setInterval(() => {
    for (const sessionId of sessions)
      void root
        .send("Target.sendMessageToTarget", {
          sessionId,
          message: JSON.stringify({
            id: ++messageId,
            method: "Runtime.getHeapUsage",
          }),
        })
        .catch(() => {});
  }, 10);
  try {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({
        viewport: mobile
          ? { width: 375, height: 812 }
          : { width: 1440, height: 900 },
      });
      try {
        const page = await context.newPage();
        const failures: string[] = [];
        page.on("pageerror", (error) => failures.push(error.name));
        const requests: string[] = [];
        page.on("request", (request) => requests.push(request.url()));
        const cdp = await context.newCDPSession(page);
        if (mobile)
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await page.addInitScript(() => {
          Object.defineProperty(window, "DecompressionStream", {
            value: undefined,
          });
        });
        await page.goto(origin);
        await page.waitForFunction(
          () => typeof window.runCheckpointCodec === "function",
        );
        for (const [name, bytes] of [
          ["checkpoint", checkpoint],
          ["large", large],
        ] as const) {
          samples.length = 0;
          const digest = createHash("sha256").update(bytes).digest("hex");
          const result = await page.evaluate(
            ({ url, digest }) => window.runCheckpointCodec(url, digest),
            { url: `${origin}/${name}.tar.zst`, digest },
          );
          expect(result.code).toBe("ok");
          expect(result.type).toBe("application/zip");
          expect(result.workers).toBe(1);
          expect(result.terminated).toBe(1);
          if (name === "large") {
            expect(result.size).toBeGreaterThan(28 * 1024 * 1024);
            expect(result.ticks).toBeGreaterThan(0);
          }
          console.info(
            JSON.stringify({
              mobileViewportAnd4xCPU: mobile,
              fixture: name,
              ...result,
              memorySamples: samples.length,
              sampledPeakWorkerBytes: Math.max(
                0,
                ...samples.map(
                  (sample) => sample.usedSize + sample.backingStorageSize,
                ),
              ),
            }),
          );
        }
        const wrong = await page.evaluate(
          ({ url }) => window.runCheckpointCodec(url, "0".repeat(64)),
          { url: `${origin}/checkpoint.tar.zst` },
        );
        expect(wrong.code).toBe("integrity");
        expect(JSON.stringify(wrong)).not.toContain("SourceConversionFailure");
        const unexpected = await page.evaluate(
          ({ url, digest }) =>
            window.runCheckpointCodec(url, digest, false, true),
          {
            url: `${origin}/checkpoint.tar.zst`,
            digest: createHash("sha256").update(checkpoint).digest("hex"),
          },
        );
        expect(unexpected).toMatchObject({
          code: "unavailable",
          terminated: 1,
          workers: 1,
          diagnostic: {
            phase: "zip.add",
            omitted: "untrusted_error_text_and_payload",
            incomplete: true,
            nodes: [
              {
                type: "TypeError",
                frames: expect.arrayContaining([
                  expect.objectContaining({
                    url: expect.stringContaining("/assets/conversion.worker-"),
                  }),
                ]),
              },
              { type: "RangeError", relation: "cause", parent: 0 },
            ],
          },
          events: expect.arrayContaining([expect.any(Array)]),
        });
        const selected = JSON.stringify(unexpected);
        expect(selected).toContain("Source conversion failed at zip.add");
        expect(selected).toContain("untrusted error text");
        expect(selected).not.toMatch(
          /path-canary|source-secret-canary|archive-content-canary/,
        );
        if (!("events" in unexpected) || !unexpected.events)
          throw new Error("Missing conversion envelope");
        expect(unexpected.events).toHaveLength(1);
        expect(JSON.stringify(unexpected.events)).toContain(
          "/assets/conversion.worker-",
        );
        expect(JSON.stringify(unexpected.events)).toContain(
          '"type":"TypeError"',
        );
        expect(JSON.stringify(unexpected.events)).toContain(
          '"type":"RangeError"',
        );
        for (const fixture of rejectedFixtures) {
          const rejected = await page.evaluate(
            ({ url, digest }) => window.runCheckpointCodec(url, digest),
            {
              url: `${origin}/${fixture.name}.tar.zst`,
              digest: createHash("sha256").update(fixture.bytes).digest("hex"),
            },
          );
          expect(rejected).toMatchObject({
            code: fixture.code,
            workers: 1,
            terminated: 1,
            events: [],
          });
          expect(JSON.stringify(rejected)).not.toMatch(
            /archive-path-canary|archive-content-canary/,
          );
        }
        console.info(
          JSON.stringify({
            fixture: "owned-zip-defect",
            mobileViewportAnd4xCPU: mobile,
            code: unexpected.code,
            workers: unexpected.workers,
            terminated: unexpected.terminated,
            actualEnvelopeCount: unexpected.events.length,
            phase: "zip.add",
            nativeTypes: ["TypeError", "RangeError"],
            compiledWorkerFrame: true,
            unsafeTextOmitted: true,
          }),
        );
        expect(wrong.terminated).toBe(1);
        const aborted = await page.evaluate(
          ({ url, digest }) => window.runCheckpointCodec(url, digest, true),
          {
            url: `${origin}/large.tar.zst`,
            digest: createHash("sha256").update(large).digest("hex"),
          },
        );
        expect(aborted.code).toBe("cancelled");
        expect(aborted.terminated).toBe(1);
        expect(failures).toEqual([]);
        expect(requests.every((url) => new URL(url).origin === origin)).toBe(
          true,
        );
        await cdp.detach();
      } finally {
        await context.close();
      }
    }
  } finally {
    clearInterval(sampler);
    await root.detach();
  }
} finally {
  await browser?.close();
  if (server)
    await new Promise<void>((resolve, reject) =>
      server?.close((error) => (error ? reject(error) : resolve())),
    );
  await rm(directory, { recursive: true, force: true });
}
