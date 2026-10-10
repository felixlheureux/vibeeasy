import { expect, type Page } from "@playwright/test";

/** Compiled presentation/lifetime proof with synthetic HTTP outcomes only. */
export async function reviewSecuritySettings(page: Page, origin: string) {
  let mode: "success" | "rejected" | "unknown" | "pending" = "success";
  const held = {
    release: undefined as (() => void) | undefined,
    settle() {
      this.release?.();
      this.release = undefined;
    },
  };
  let passwordCalls = 0;
  let sessionCalls = 0;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${origin}/api/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/identity")
      return route.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      });
    if (path === "/api/account")
      return route.fulfill({
        json: { email: "security-review@example.invalid" },
      });
    if (path === "/api/account/change-password") passwordCalls++;
    else if (path === "/api/account/revoke-other-sessions") sessionCalls++;
    else throw new Error(`Unexpected security review path: ${path}`);
    if (mode === "pending")
      await new Promise<void>((resolve) => {
        held.release = resolve;
      });
    if (mode === "unknown") return route.abort("failed");
    return route.fulfill({ status: mode === "rejected" ? 400 : 204, body: "" });
  });
  const submit = page.getByRole("button", {
    name: "Change password",
    exact: true,
  });
  const sessions = page.getByRole("button", {
    name: "Sign out other sessions",
    exact: true,
  });
  const current = page.getByLabel("Current password", { exact: true });
  const next = page.getByLabel("New password", { exact: true });
  const confirm = page.getByLabel("Confirm new password", { exact: true });
  const fill = async () => {
    await current.fill("synthetic current value");
    await next.fill("synthetic replacement value");
    await confirm.fill("synthetic replacement value");
  };
  const reflow = async () => {
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  };
  for (const width of [1440, 375, 320, 640]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      mode = "success";
      await page.goto(`${origin}/account/security`);
      await expect(current).toBeVisible();
      await page.evaluate(
        (theme) => {
          localStorage.setItem("vibeeasy-appearance", theme);
        },
        dark ? "dark" : "light",
      );
      await page.reload();
      await expect(current).toBeVisible();
      await expect(page.locator("html")).toHaveClass(dark ? /dark/ : /light/);
      await expect(
        page.getByRole("heading", { name: "Password", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Other sessions", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
      await reflow();
      await expect(current).toHaveAttribute("autocomplete", "current-password");
      await expect(next).toHaveAttribute("autocomplete", "new-password");
      await expect(confirm).toHaveAttribute("autocomplete", "new-password");
      await current.focus();
      await expect(current).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(next).toBeFocused();
      const beforePassword = passwordCalls;
      await submit.click();
      await expect(current).toHaveAttribute("aria-invalid", "true");
      expect(passwordCalls).toBe(beforePassword);
      await reflow();
      await fill();
      const sameField = await current.elementHandle();
      await current.focus();
      await page.setViewportSize({
        width: width === 1440 ? 375 : 1440,
        height: 900,
      });
      await expect(current).toHaveValue("synthetic current value");
      await expect(current).toBeFocused();
      expect(
        await current.evaluate(
          (element, original) => element === original,
          sameField,
        ),
      ).toBe(true);
      await page.setViewportSize({ width, height: 900 });
      mode = "pending";
      await confirm.press("Enter");
      await expect(
        page.getByRole("button", { name: "Changing password…" }),
      ).toBeDisabled();
      await expect(sessions).toBeDisabled();
      await expect(
        page.getByText(
          "Wait for your password change to finish before signing out other sessions.",
        ),
      ).toBeVisible();
      await confirm.press("Enter");
      expect(passwordCalls).toBe(beforePassword + 1);
      mode = "rejected";
      held.settle();
      await expect(
        page.getByText("Password not changed", { exact: true }),
      ).toBeVisible();
      await expect(current).toHaveValue("");
      await expect(submit).toBeEnabled();
      await reflow();
      mode = "unknown";
      await fill();
      await submit.click();
      await expect(
        page.getByText("Change unconfirmed", { exact: true }),
      ).toBeVisible();
      await expect(submit).toBeDisabled();
      await expect(submit).toHaveAccessibleDescription(
        /Sign in with your new password/,
      );
      await expect(current).toHaveValue("");
      await expect(next).toHaveValue("");
      await expect(confirm).toHaveValue("");
      expect(passwordCalls).toBe(beforePassword + 2);
      await reflow();
      await page.getByRole("link", { name: "Account", exact: true }).click();
      await page.getByRole("link", { name: "Security", exact: true }).click();
      await expect(submit).toBeEnabled();
      mode = "success";
      await fill();
      await confirm.press("Enter");
      await expect(
        page.getByText("Password updated", { exact: true }),
      ).toBeVisible();
      await expect(current).toHaveValue("");
      await expect(submit).toBeEnabled();
      const beforeSession = sessionCalls;
      mode = "pending";
      await sessions.click();
      await expect(
        page.getByRole("button", { name: "Signing out other sessions…" }),
      ).toBeDisabled();
      await expect(submit).toBeDisabled();
      await expect(
        page.getByText(
          "Wait for other sessions to be signed out before changing your password.",
        ),
      ).toBeVisible();
      mode = "unknown";
      held.settle();
      await expect(
        page.getByText("Sign-out unconfirmed", { exact: true }),
      ).toBeVisible();
      await expect(sessions).toBeEnabled();
      mode = "rejected";
      await sessions.click();
      await expect(
        page.getByText("Sessions not signed out", { exact: true }),
      ).toBeVisible();
      mode = "success";
      await sessions.click();
      await expect(
        page.getByText("Sessions signed out", { exact: true }),
      ).toBeVisible();
      await expect(sessions).toBeEnabled();
      expect(sessionCalls).toBe(beforeSession + 3);
      await reflow();
      expect(
        await page.evaluate(
          () =>
            Object.entries(localStorage).every(
              ([key]) => key === "vibeeasy-appearance",
            ) && sessionStorage.length === 0,
        ),
      ).toBe(true);
      expect(new URL(page.url()).search).toBe("");
    }
  }
  expect(errors).toEqual([]);
}
