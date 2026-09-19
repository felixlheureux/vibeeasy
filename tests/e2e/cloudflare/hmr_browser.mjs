#!/usr/bin/env node
import readline from "readline";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require(path.resolve(__dirname, "../../../packages/sandbox-bridge/node_modules/playwright")));
}

async function runCheck(url, marker, timeoutMs = 45000) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url, { timeout: timeoutMs, waitUntil: "networkidle" }).catch(() => {});
    await page.waitForFunction(
      (expected) => document.body && document.body.innerText.includes(expected),
      marker,
      { timeout: timeoutMs }
    );
    console.log("OK");
    process.exit(0);
  } catch (err) {
    console.error(`CHECK_FAILED: ${err.message}`);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

async function runInteractive() {
  let browser = null;
  let page = null;
  let pageInstanceId = null;

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  });

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(" ");
    const cmd = parts[0];

    try {
      if (cmd === "OPEN") {
        const url = parts[1];
        const marker = parts[2] || "VIBEEASY_E2E_INITIAL";
        const timeout = parseInt(parts[3] || "45000", 10);

        if (browser) await browser.close();
        browser = await chromium.launch({ headless: true });
        page = await browser.newPage();

        await page.goto(url, { timeout, waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          (m) => document.body && document.body.innerText.includes(m),
          marker,
          { timeout }
        );

        pageInstanceId = "instance_" + Date.now() + "_" + Math.random().toString(36).slice(2);
        await page.evaluate((id) => {
          window.__VIBEEASY_E2E_PAGE_INSTANCE__ = id;
          window.__VIBEEASY_E2E_RELOADED__ = false;
          window.addEventListener("beforeunload", () => {
            window.__VIBEEASY_E2E_RELOADED__ = true;
          });
        }, pageInstanceId);

        console.log(`READY ${pageInstanceId}`);
      } else if (cmd === "WAIT_HMR") {
        const updatedMarker = parts[1] || "VIBEEASY_E2E_UPDATED";
        const timeout = parseInt(parts[2] || "45000", 10);

        if (!page) {
          throw new Error("Page is not opened");
        }

        // Wait for updated DOM marker without navigating or reloading
        await page.waitForFunction(
          (m) => document.body && document.body.innerText.includes(m),
          updatedMarker,
          { timeout }
        );

        // Assert window page instance survived and no reload event fired
        const result = await page.evaluate(() => {
          return {
            instance: window.__VIBEEASY_E2E_PAGE_INSTANCE__,
            reloaded: window.__VIBEEASY_E2E_RELOADED__,
            dom: document.body ? document.body.innerText : "",
          };
        });

        if (result.instance !== pageInstanceId) {
          throw new Error(`Page instance was destroyed or reset! Expected ${pageInstanceId}, got ${result.instance}`);
        }
        if (result.reloaded) {
          throw new Error("Page was reloaded (beforeunload was triggered)!");
        }

        console.log("HMR_SUCCESS");
      } else if (cmd === "CLOSE") {
        if (browser) await browser.close();
        console.log("CLOSED");
        process.exit(0);
      } else {
        console.error(`UNKNOWN_COMMAND: ${cmd}`);
      }
    } catch (err) {
      console.log(`ERROR ${err.message}`);
    }
  }
}

const args = process.argv.slice(2);
if (args[0] === "check") {
  const url = args[1];
  const marker = args[2];
  const timeout = parseInt(args[3] || "45000", 10);
  runCheck(url, marker, timeout);
} else if (args[0] === "interactive") {
  runInteractive();
} else {
  console.error("Usage: node hmr_browser.mjs check <url> <marker> [timeoutMs] | interactive");
  process.exit(1);
}
