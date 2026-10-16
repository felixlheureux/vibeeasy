import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const [origin, runId] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    extraHTTPHeaders: { "Tailscale-User-Login": "felix@example.com" },
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  await page.goto(`${origin}/runs/${runId}`);
  const instructions = page.locator('textarea[name="notes"]');
  const continueButton = page.getByRole("button", {
    name: "Continue with these instructions",
  });
  await expect(continueButton).toBeDisabled();
  for (const width of [390, 820, 1100, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Run page fits at ${width}px`);
    const button = await continueButton.boundingBox();
    const card = await page.locator("#operator-note").boundingBox();
    assert.ok(button.x + button.width <= card.x + card.width, `Continue button fits at ${width}px`);
  }
  const prompt = "Resolve this blocker, preserving the unfinished diff.";
  await instructions.fill(prompt);
  const stopped = await context.request.post(`${origin}/fixture/finish`, {
    headers: { Origin: origin },
    form: { csrf: "test-csrf-token" },
  });
  assert.equal(stopped.status(), 200);
  // The polling summary must unlock recovery without replacing a typed prompt.
  await expect(continueButton).toBeEnabled({ timeout: 10000 });
  await expect(instructions).toHaveValue(prompt);
  await page.getByRole("link", { name: "Continue / run again" }).click();
  await expect(instructions).toBeInViewport();
  await page.screenshot({ path: "/tmp/runner-recovery-form.png", fullPage: true });
  await continueButton.click();
  // The task is held: the rejected request must keep the prompt and offer a
  // genuinely independent instruction run, not the same admission loop again.
  await expect(page.getByRole('alert')).toContainText('on human hold');
  await expect(instructions).toHaveValue(prompt);
  await page.getByRole('button', { name: 'Run my instructions', exact: true }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/runs/") && !url.pathname.endsWith(runId));
  await expect(instructions).toHaveValue(prompt);
  await expect(continueButton).toBeDisabled();
  await expect(page.locator('#run-summary h2')).toHaveText('Instruction run');
  const instructionId = new URL(page.url()).pathname.split('/').at(-1);
  const replanned = await context.request.post(`${origin}/fixture/replan`, {
    headers: { Origin: origin }, form: { csrf: "test-csrf-token" },
  });
  assert.equal(replanned.status(), 200);
  await page.goto(`${origin}/?resume=${instructionId}`);
  const mode = page.getByRole('combobox', { name: 'Run mode' });
  const assignment = page.getByRole('textbox', { name: /^Assignment\b/ });
  const limit = page.getByRole('spinbutton', { name: 'Task limit' });
  await expect(mode).toHaveValue('instruction');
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

