import { expect, type Page } from "@playwright/test";

/** Actual feature panel, synthetic identity/context; no hosted interoperability claim. */
export async function reviewProjectAgentSetup(page: Page) {
  const panel = page.getByRole("region", { name: "Assistant handoff" });
  const prompt = panel.getByRole("button", { name: "Copy prompt" });
  await expect(prompt).toBeVisible();
  await panel.getByRole("radio", { name: "ChatGPT" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel.getByRole("radio", { name: "Claude" })).toBeChecked();
  await expect(
    panel.getByText(/Free accounts have a one-connector limit/),
  ).toBeVisible();
  await panel.getByRole("radio", { name: "Gemini" }).click();
  await expect(panel.getByText(/age 18 or over, US location/)).toBeVisible();
  await expect(
    panel.getByRole("link", { name: "Open Gemini" }),
  ).toHaveAttribute("href", "https://gemini.google.com");
  await expect(
    panel.getByRole("link", { name: "Open Gemini" }),
  ).toHaveAttribute("rel", "noopener noreferrer");
  // A synthetic external response proves popup/return behavior without provider sign-in.
  const external = "https://gemini.google.com/**";
  await page.context().route(external, (route) => {
    expect(route.request().url()).toBe("https://gemini.google.com/");
    return route.fulfill({
      contentType: "text/html",
      body: "<title>Synthetic assistant destination</title>",
    });
  });
  const opened = page.waitForEvent("popup");
  await panel.getByRole("link", { name: "Open Gemini" }).click();
  const popup = await opened;
  await popup.waitForLoadState("domcontentloaded");
  expect(popup.url()).toBe("https://gemini.google.com/");
  await popup.close();
  await page.context().unroute(external);
  await expect(panel.getByRole("radio", { name: "Gemini" })).toBeChecked();
  await panel.getByRole("radio", { name: "Other" }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
  });
  await prompt.click();
  await expect(
    panel.getByText(/Could not copy. Select the text above/),
  ).toBeVisible();
  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, "clipboard");
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
  await prompt.click();
  const copied = [await page.evaluate(() => navigator.clipboard.readText())];
  expect(copied).toHaveLength(1);
  expect(copied[0]).toContain("public ID: prj_");
  expect(copied[0]).toContain("do not create another");
  await expect(
    panel.getByText("Copied—paste it into your assistant."),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Already connected" }).click();
  await expect(
    panel.getByRole("heading", { name: "3. Send your Project prompt" }),
  ).toBeFocused();
  await expect(panel.getByRole("radio")).toHaveCount(0);
  await panel.getByRole("button", { name: "Show connection steps" }).click();
  await expect(panel.getByRole("radio", { name: "Other" })).toBeChecked();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
}
