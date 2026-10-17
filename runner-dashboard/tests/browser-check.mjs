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
      const task = await page.locator('#task-activity').boundingBox();
      assert.ok(task.y + task.height <= composer.y, `Prompt box follows task details at ${width}px`);
      assert.ok(composer.y < activity.y, `Prompt box precedes the activity feed at ${width}px`);
      assert.ok(Math.abs(composer.width - activity.width) < 2, `Prompt and activity widths match at ${width}px`);
    }
  }
  for (const [phase, expected] of [['validating', 'complete · running'], ['repairing', 'complete · failed'], ['closing', 'closing']]) {
    const response = await context.request.post(`${origin}/fixture/validation-phase?phase=${phase}`,
      { headers: { Origin: origin }, form: { csrf: 'test-csrf-token' } });
    assert.equal(response.status(), 200);
    await expect(page.locator('#task-activity')).toContainText(expected);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Validation phase fits at ${width}px`);
    }
  }
  await context.request.post(`${origin}/fixture/validation-phase?phase=implementing`,
    { headers: { Origin: origin }, form: { csrf: 'test-csrf-token' } });
  const logUpdate = async (rollout = false) => {
    const response = await context.request.post(`${origin}/fixture/events`, {
      headers: { Origin: origin }, form: { csrf: 'test-csrf-token', ...(rollout ? { rollout: '1' } : {}) },
    });
    assert.equal(response.status(), 200);
  };
  const agentMessagesButton = page.getByRole('button', { name: 'Agent messages', exact: true });
  const agentMessages = page.getByRole('dialog', { name: 'Agent messages', exact: true });
  await agentMessagesButton.click();
  await expect(agentMessages).toContainText('No recent agent messages yet.');
  await agentMessages.getByRole('button', { name: 'Close', exact: true }).click();
  const taskInstructions = page.locator('#task-activity details[data-key^="instructions:"]');
  await taskInstructions.locator('summary').click();
  await page.locator('#live-message textarea').fill('Draft across new logs.');
  await logUpdate();
  const firstLog = page.locator('.agent-copy').filter({ hasText: 'Reading message 1' });
  await expect(firstLog).toBeVisible();
  await firstLog.click();
  const reader = page.getByRole('dialog', { name: 'Agent', exact: true });
  const readingText = reader.locator('[data-log-reader-content]');
  await expect(reader).toBeVisible();
  await expect(readingText).toContainText('<img src=x');
  await expect(reader.locator('img,script')).toHaveCount(0);
  assert.equal(await page.locator('body').getAttribute('data-unsafe-log'), null);
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const bounds = await reader.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, `Log reader fits at ${width}px`);
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 1000, `Log reader height fits at ${width}px`);
  }
  const snapshot = await readingText.textContent();
  await readingText.evaluate(node => { node.scrollTop = 160; });
  assert.equal(await readingText.evaluate(node => node.scrollTop), 160);
  await logUpdate(true);
  await expect(page.locator('#timeline')).toContainText('Later activity 44');
  await expect(taskInstructions).toHaveAttribute('open', '');
  const notice = page.getByText('Showing a bounded recent window. Download events.jsonl for the full emitted history.', { exact: true });
  await expect(notice).toBeVisible();
  assert.ok((await page.locator('#live-message').boundingBox()).y < (await notice.boundingBox()).y);
  await expect(firstLog).toHaveCount(0);  // The source has left the bounded window.
  await expect(reader).toBeVisible();
  assert.equal(await readingText.textContent(), snapshot);
  assert.equal(await readingText.evaluate(node => node.scrollTop), 160);
  await page.keyboard.press('Escape');
  await expect(reader).not.toBeVisible();
  await expect(page.locator('#live-message textarea')).toHaveValue('Draft across new logs.');
  await logUpdate();
  const commandLog = page.getByRole('button', { name: 'Open Command · exit 0 log message' }).first();
  await expect(commandLog).toBeVisible();
  await commandLog.locator('..').locator('summary').click();
  await expect(page.locator('#log-reader')).not.toBeVisible();
  await commandLog.focus();
  await page.keyboard.press('Enter');
  const commandReader = page.getByRole('dialog', { name: 'Command · exit 0', exact: true });
  await expect(commandReader).toBeVisible();
  await expect(commandReader.locator('[data-log-reader-content]')).toContainText('Command output to read separately.');
  assert.equal((await commandReader.locator('[data-log-reader-content]').textContent()).length, 12000);
  await expect(commandReader.locator('[data-log-reader-truncated]')).toContainText('Recent 12,000 characters');
  await commandReader.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(commandReader).not.toBeVisible();
  await expect(commandLog).toBeFocused();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await commandLog.click();
    await expect(commandReader).toBeVisible();
    const bounds = await commandReader.boundingBox();
    await page.mouse.click(bounds.x + 2, bounds.y + 2);  // Inside dialog padding.
    await expect(commandReader).toBeVisible();
    await page.mouse.move(bounds.x + 20, bounds.y + 120);
    await page.mouse.down();
    await page.mouse.move(2, 2);  // A drag that starts inside must not dismiss it.
    await page.mouse.up();
    await expect(commandReader).toBeVisible();
    await page.mouse.click(2, 2);
    await expect(commandReader).not.toBeVisible();
    await expect(commandLog).toBeFocused();
  }
  await agentMessagesButton.click();
  const recentMessages = agentMessages.locator('[data-agent-messages-content]');
  await expect(recentMessages).toContainText('Reading message 3');
  await expect(recentMessages).not.toContainText('fixture command');
  await expect(recentMessages).not.toContainText('Command output to read separately.');
  await expect(recentMessages.locator('img,script')).toHaveCount(0);
  assert.equal(await recentMessages.locator('.agent-message').count(), 40);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const bounds = await agentMessages.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, `Agent messages fit at ${width}px`);
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 1000);
  }
  const recentSnapshot = await recentMessages.textContent();
  await recentMessages.evaluate(node => { node.scrollTop = 160; });
  await logUpdate();
  await expect(page.locator('#timeline')).toContainText('Reading message 4');
  assert.equal(await recentMessages.textContent(), recentSnapshot);
  assert.equal(await recentMessages.evaluate(node => node.scrollTop), 160);
  const refreshMessages = agentMessages.getByRole('button', { name: 'Refresh', exact: true });
  await refreshMessages.click();
  await expect(recentMessages.locator('.agent-message').first()).toContainText('Reading message 4');
  const refreshedSnapshot = await recentMessages.textContent();
  await page.route('**/agent-messages', route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await refreshMessages.click();
  await expect(agentMessages.getByRole('status')).toContainText('Unable to load agent messages');
  assert.equal(await recentMessages.textContent(), refreshedSnapshot);
  await expect(refreshMessages).toBeEnabled();
  await page.unroute('**/agent-messages');
  await page.mouse.click(2, 2);
  await expect(agentMessages).not.toBeVisible();
  await expect(agentMessagesButton).toBeFocused();
  await agentMessagesButton.focus();
  await page.keyboard.press('Enter');
  await expect(agentMessages).toContainText('Reading message 4');
  await page.keyboard.press('Escape');
  await expect(agentMessages).not.toBeVisible();
  await page.getByRole('button', { name: 'Stop after task', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo stop', exact: true })).toBeEnabled();
  await expect(page.locator('#run-summary')).toContainText('Will stop after this task.');
  await expect(page.getByRole('button', { name: 'Send to active agent' })).toBeEnabled();
  await page.locator('textarea[name="message"]').fill('Finish carefully, then stop after this task.');
  await page.getByRole('button', { name: 'Send to active agent' }).click();
  await expect(page.locator('#run-summary')).toContainText('Queued');
  await expect(page.locator('#run-summary')).toContainText('Will stop after this task.');
  await expect(page.getByRole('button', { name: 'Undo stop', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Send to active agent' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo stop', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop after task', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Send to active agent' })).toBeEnabled();
  let stopPosts = controlPosts;
  await page.reload();
  assert.equal(controlPosts, stopPosts, 'Refresh does not resubmit stop or undo');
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
  await expect(page.locator('#task-activity')).toContainText('Instructions');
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
  await expect(page.locator('#run-summary h2')).toHaveText('Continuing conversation');
  await expect(page.locator('#run-summary')).toContainText('0 / 20 verified tasks');
  await expect(page.locator('#earlier-activity')).toContainText('Reading message 4');
  await page.locator('#earlier-activity').getByRole('button', { name: 'Open Agent log message' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Agent', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await agentMessagesButton.click();
  await expect(agentMessages).toContainText('Reading message 4');
  await page.mouse.click(2, 2);
  await expect(agentMessages).not.toBeVisible();
  const continuedOutput = await context.request.post(`${origin}/fixture/continued-events`, {
    headers: { Origin: origin }, form: { csrf: 'test-csrf-token' },
  });
  assert.equal(continuedOutput.status(), 200);
  await expect(page.locator('#timeline')).toContainText('Continued live update', { timeout: 4000 });
  await expect(page.locator('#earlier-activity')).toContainText('Reading message 4');
  await agentMessagesButton.click();
  await expect(agentMessages).toContainText('Continued live update');
  await expect(agentMessages).toContainText('Reading message 4');
  await page.keyboard.press('Escape');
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

