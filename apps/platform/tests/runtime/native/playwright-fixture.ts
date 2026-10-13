import {
  DEV_SERVER_PORT,
  PLAYWRIGHT_MODULE,
  VERIFICATION_DIR,
} from "../../../src/sandbox/native-io.js";

// Ordinary upstream APIs in an agent-shaped ESM script, executed from Project cwd.
export function playwrightScript(run: string, mode: string): string {
  return `
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from ${JSON.stringify(PLAYWRIGHT_MODULE)};
const run = ${JSON.stringify(`${VERIFICATION_DIR}/${run}`)};
fs.mkdirSync(run, { recursive: true });
const profile = run + '/profile';
const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end(${JSON.stringify("<button onclick=\"document.querySelector('output').textContent='clicked'\">Click</button><output>waiting</output>")});
});
const stopped = new AbortController();
const stop = () => stopped.abort();
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
let context;
try {
  await new Promise(resolve => server.listen(${DEV_SERVER_PORT}, '127.0.0.1', resolve));
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, viewport: { width: 1280, height: 720 },
  });
  const page = context.pages()[0];
  const failures = [];
  page.on('pageerror', () => failures.push('pageerror'));
  page.on('requestfailed', () => failures.push('requestfailed'));
  await page.goto('http://127.0.0.1:${DEV_SERVER_PORT}', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Click', exact: true }).click();
  assert.equal(await page.locator('output').textContent(), 'clicked');
  assert.deepEqual(failures, []);
  await page.screenshot({ path: run + '/result.png' });
  // Record exact admitted browser identities, including its detached group.
  const browsers = [];
  for (const pid of fs.readdirSync('/proc').filter(p => /^\\d+$/.test(p))) {
    try {
      const cmd = fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8');
      if (!cmd.startsWith(process.env.PLAYWRIGHT_BROWSERS_PATH + '/')) continue;
      const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      browsers.push({ pid: Number(pid), group: Number(fields[2]), birth: fields[19] });
    } catch (error) { if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error; }
  }
  assert.ok(browsers.length > 0);
  assert.ok(browsers.some(p => p.group === p.pid), 'upstream detached browser group observed');
  fs.writeFileSync(run + '/admitted.json', JSON.stringify(browsers));
  console.log(JSON.stringify({ version: context.browser().version(), browsers, cwd: process.cwd(), sharedMemory: fs.statfsSync('/dev/shm').blocks * fs.statfsSync('/dev/shm').bsize }));
  if (${JSON.stringify(mode)} === 'failure') assert.fail('synthetic assertion failure');
  if (${JSON.stringify(mode)} === 'deadline') {
    if (!stopped.signal.aborted) await new Promise(resolve => stopped.signal.addEventListener('abort', resolve, { once: true }));
  }
} finally {
  try { await context?.close(); }
  finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(profile, { recursive: true, force: true });
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
  }
}
`;
}

export function inspectPlaywrightRun(run: string): string {
  return `
const fs = require('node:fs'), assert = require('node:assert/strict');
const run = ${JSON.stringify(`${VERIFICATION_DIR}/${run}`)};
const admitted = JSON.parse(fs.readFileSync(run + '/admitted.json', 'utf8'));
for (const row of admitted) {
  try {
    const stat = fs.readFileSync('/proc/' + row.pid + '/stat', 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    assert.ok(fields[19] !== row.birth || fields[0] === 'Z', 'admitted browser still live');
  } catch (error) { if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error; }
}
for (const pid of fs.readdirSync('/proc').filter(p => /^\\d+$/.test(p))) {
  try {
    const cmd = fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8');
    assert.ok(!cmd.startsWith(process.env.PLAYWRIGHT_BROWSERS_PATH + '/'), 'browser descendant survived');
  } catch (error) { if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error; }
}
assert.ok(!fs.existsSync(run + '/profile'));
assert.equal(fs.readFileSync(run + '/result.png').subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
assert.equal(fs.readFileSync('sentinel', 'utf8'), 'newer unsaved source');
assert.deepEqual(fs.readdirSync('.').sort(), ['sentinel', 'verify.mjs']);
assert.ok(!fs.existsSync('/workspace/.vibeeasy/d1'));
fs.rmSync(run, { recursive: true });
console.log('exact browser identities settled; raster verified; source preserved');
`;
}
