import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";

const [origin, runId] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    extraHTTPHeaders: { "Tailscale-User-Login": "felix@example.com" },
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  let controlPosts = 0;
  page.on('request', request => { if (request.method() === 'POST') controlPosts++; });
  await page.goto(`${origin}/runs/${runId}`);
  const instructions = page.locator('textarea[name="notes"]');
  await expect(page.locator('#operator-note')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Full attempt', exact: true })).toHaveCount(0);
  for (const width of [390, 820, 1100, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Run page fits at ${width}px`);
    {
      const composer = await page.locator('#live-message').boundingBox();
      const activity = await page.locator('#timeline').boundingBox();
      assert.ok(composer.y < activity.y, `Prompt box precedes the activity feed at ${width}px`);
      assert.ok(Math.abs(composer.width - activity.width) < 2, `Prompt and activity widths match at ${width}px`);
    }
  }
  const message = page.locator('textarea[name="message"]');
  const send = page.getByRole('button', { name: 'Send to active agent' });
  await expect(send).toBeEnabled();
  await message.fill('Keep the current implementation focused.');
  await send.click();
  await page.waitForURL((url) => url.pathname === `/runs/${runId}`);
  await expect(message).toHaveValue('');
  await expect(page.locator('#run-summary')).toContainText('Queued');
  let posted = controlPosts;
  await page.reload();
  assert.equal(controlPosts, posted, 'Refresh does not resubmit a live message');
  const ack = await context.request.post(`${origin}/fixture/ack`, {
    headers: { Origin: origin }, form: { csrf: 'test-csrf-token' },
  });
  assert.equal(ack.status(), 200);
  await message.fill('Preserve my typed message while polling.');
  await expect(page.locator('#run-summary')).toContainText('Accepted', { timeout: 10000 });
  await expect(message).toHaveValue('Preserve my typed message while polling.');
  // The stream updates stopped controls with periodic summary polling disabled.
  await page.evaluate(() => {
    const summary = document.querySelector('#run-summary');
    summary.setAttribute('hx-trigger', 'run-state-changed');
    htmx.process(summary);
  });
  const stopped = await context.request.post(`${origin}/fixture/finish`, {
    headers: { Origin: origin }, form: { csrf: 'test-csrf-token' },
  });
  assert.equal(stopped.status(), 200);
  await expect(page.getByRole('button', { name: 'Stop now', exact: true })).toHaveCount(0, { timeout: 4000 });
  const continueButton = page.getByRole('button', { name: 'Continue with instructions', exact: true });
  await expect(continueButton).toBeEnabled();
  await expect(page.locator('#live-message textarea')).toHaveValue('Preserve my typed message while polling.');
  await expect(page.locator('[data-agent-composer]')).toHaveAttribute('action', `/runs/${runId}/resume`);
  await expect(page.locator('#run-summary')).not.toContainText('Stopping');
  const runDetails = page.locator('details[data-key^="run-details:"]');
  const diagnostics = page.locator('details[data-key^="runner-diagnostics:"]');
  await runDetails.locator('summary').click();
  await diagnostics.locator('summary').click();
  async function refreshSummary() {
    await page.evaluate(() => new Promise(resolve => {
      document.querySelector('#run-summary').addEventListener('htmx:afterSwap', () => resolve(), { once: true });
      htmx.trigger('#run-summary', 'run-state-changed');
    }));
    await expect(page.locator('#run-summary')).toContainText('Disposable runner diagnostics');
  }
  await refreshSummary();
  await expect(runDetails).toHaveAttribute('open', '');
  await expect(diagnostics).toHaveAttribute('open', '');
  await runDetails.locator('summary').click();
  await refreshSummary();
  await expect(runDetails).not.toHaveAttribute('open', '');
  await expect(diagnostics).toHaveAttribute('open', '');

  await page.locator('.page-heading').getByRole('link', { name: 'Run history', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Run history', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Task attempts', exact: true })).toHaveCount(0);
  await page.locator(`.attempt-row[href="/runs/${runId}"]`).click();
  await expect(page.getByRole('heading', { name: 'Run activity', exact: true })).toBeVisible();
  await expect(page.locator('#timeline')).toContainText('Instructions');
  await expect(continueButton).toBeEnabled();
  await expect(page.locator('#live-message textarea')).toHaveValue('');
  await page.getByText('Files and diagnostics', { exact: true }).click();
  const pendingDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'prompt.txt', exact: true }).click();
  const download = await pendingDownload;
  assert.equal(await readFile(await download.path(), 'utf8'), 'Disposable browser prompt');
  await expect(page.getByRole('link', { name: 'Start a run', exact: true })).toHaveCount(0);
  await page.locator('nav').getByRole('link', { name: 'Overview' }).click();
  const firstMode = page.getByRole('combobox', { name: 'Run mode' });
  const firstSession = page.getByRole('combobox', { name: 'Session to continue' });
  await expect(firstMode).toHaveValue('queue');
  await expect(firstMode.locator('option:checked')).toHaveText('Next task');
  await expect(firstSession).toHaveValue('');
  await firstMode.selectOption('continue');
  const saved = await firstSession.locator('option').nth(1).getAttribute('value');
  await firstSession.selectOption(saved);
  await page.goto(`${origin}/runs/${runId}`);
  await expect(page.locator('[data-resume-session]')).toHaveValue(saved);
  await page.locator('#live-message textarea').fill('Resolve this blocker, preserving the unfinished diff.');
  await continueButton.click();
  await page.waitForURL((url) => url.pathname.startsWith('/runs/') && !url.pathname.endsWith(runId));
  await expect(page.locator('#run-summary h2')).toHaveText('Instruction run');
  let previousPosts = controlPosts;
  await page.reload();
  assert.equal(controlPosts, previousPosts, 'Refreshing a started run only sends GET');
  const instructionId = new URL(page.url()).pathname.split('/').at(-1);
  await page.goto(`${origin}/`);
  await expect(page.locator('[data-start]')).toBeDisabled();
  await expect(instructions).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Session to continue' })).toHaveValue('');
  await page.goto(`${origin}/runs/${runId}`);
  await expect(page.locator('#operator-note')).toHaveCount(0);
  const replanned = await context.request.post(`${origin}/fixture/replan`, {
    headers: { Origin: origin }, form: { csrf: "test-csrf-token" },
  });
  assert.equal(replanned.status(), 200);
  await page.goto(`${origin}/?resume=${instructionId}`);
  const mode = page.getByRole('combobox', { name: 'Run mode' });
  const assignment = page.getByRole('textbox', { name: /^Assignment\b/ });
  const limit = page.getByRole('spinbutton', { name: 'Task limit' });
  await expect(page.getByRole('combobox', { name: 'Session to continue' })).toHaveValue('');
  await expect(mode).toHaveValue('queue');
  await mode.selectOption('continue');
  await expect(assignment).toBeEnabled();
  await expect(limit).toBeEnabled();
  await mode.selectOption('instruction');
  await expect(assignment).toBeDisabled();
  await expect(limit).toBeDisabled();
  await expect(instructions).toHaveAttribute('required', '');
  await mode.selectOption('continue');
  await expect(assignment).toBeEnabled();
  await assignment.fill('tasks/9-first.md');
  await limit.fill('3');
  await mode.selectOption('queue');
  await expect(assignment).toBeDisabled();
  await expect(limit).toBeEnabled();
  await instructions.fill('Implement prerequisite 8 and preserve the held task.');
  const model = page.getByRole('textbox', { name: /^Model\b/ });
  const originalModel = await model.inputValue();
  await model.fill('invalid model!');
  await page.locator('form[action="/start"] button[type="submit"]').click();
  await expect(page.getByRole('alert')).toContainText('Enter a model ID');
  assert.equal(new URL(page.url()).pathname, '/');
  assert.ok(new URL(page.url()).searchParams.has('draft'));
  previousPosts = controlPosts;
  await page.reload();
  await expect(instructions).toHaveValue('Implement prerequisite 8 and preserve the held task.');
  assert.equal(controlPosts, previousPosts, 'Refreshing a rejected start only sends GET');
  await model.fill(originalModel);
  await page.locator('form[action="/start"] button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith('/runs/'));
  await expect(page.locator('#run-summary h2')).toHaveText('tasks/8-prerequisite.md');

  for (const width of [390, 820, 1100, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${origin}/tasks`);
    const table = await page.locator(".task-table").boundingBox();
    const caption = await page.locator(".task-list-caption").boundingBox();
    const row = await page.locator(".task-row").first().boundingBox();
    assert.ok(Math.abs(table.width - caption.width) <= 2, `Full width caption at ${width}px`);
    assert.ok(Math.abs(row.x - caption.x) <= 1, `Aligned rows at ${width}px`);
    assert.ok(Math.abs(row.width - caption.width) <= 1, `Aligned widths at ${width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No horizontal overflow at ${width}px`);
    const heading = await page.locator(".page-heading").boundingBox();
    assert.ok(Math.abs(heading.x - table.x) <= 1, `Aligned page content at ${width}px`);
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `/tmp/runner-tasks-${width}.png`, fullPage: true });
    }
  }
  await page.getByRole("textbox", { name: "Search tasks" }).fill("second");
  await expect(page.locator(".task-row")).toHaveCount(1);
  await expect(page.locator(".task-row")).toContainText("2-second.md");
} finally {
  await browser.close();
}

