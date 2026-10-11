import { type Browser, expect, type Page } from "@playwright/test";

/** Real dashboard → BFF → Platform → Better Auth/PostgreSQL account mutations. */
export async function reviewAccountSecurity(
  page: Page,
  browser: Browser,
  dashboardUrl: string,
  email: string,
  password: string,
) {
  const peer = await browser.newContext();
  const changedPassword = `${password}-changed`;
  const origin = new URL(dashboardUrl).origin;
  const changeUrl = new URL("/api/account/change-password", dashboardUrl).href;
  const revokeUrl = new URL("/api/account/revoke-other-sessions", dashboardUrl)
    .href;
  const identityUrl = new URL("/api/identity", dashboardUrl).href;
  let passwordRequests = 0;
  const count = (request: import("@playwright/test").Request) => {
    if (request.url() === changeUrl && request.method() === "POST")
      passwordRequests++;
  };
  page.on("request", count);
  const signInPeer = async (credential: string) =>
    peer.request.post(new URL("/api/sign-in", dashboardUrl).href, {
      headers: { Origin: origin },
      data: { email, password: credential },
    });
  const fill = async (current: string, next: string, confirmation = next) => {
    await page.getByLabel("Current password", { exact: true }).fill(current);
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page
      .getByLabel("Confirm new password", { exact: true })
      .fill(confirmation);
  };
  try {
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByRole("menuitem", { name: "Security", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(
      new URL("/account/security", dashboardUrl).href,
    );
    await expect(page.locator("#main")).toBeFocused();
    expect(
      (
        await peer.request.post(changeUrl, {
          headers: { Origin: origin },
          data: { current_password: password, new_password: changedPassword },
        })
      ).status(),
    ).toBe(401);
    for (const url of [changeUrl, revokeUrl]) {
      const rejected = await page.request.post(url, {
        headers: {
          Origin: "https://prj-example.preview.vibeeasy.dev",
          "Sec-Fetch-Site": "same-site",
        },
        data:
          url === changeUrl
            ? { current_password: password, new_password: changedPassword }
            : {},
      });
      expect(rejected.status()).toBe(403);
      expect((await page.request.get(url)).status()).toBe(404);
    }
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 812 },
      { width: 640, height: 360 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(
        page.getByRole("heading", { name: "Security", exact: true }),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
      await page.screenshot({
        path: `/tmp/task268-security-${viewport.width}.png`,
        fullPage: true,
      });
      for (const label of [
        "Current password",
        "New password",
        "Confirm new password",
      ]) {
        const field = page.getByLabel(label, { exact: true });
        await field.focus();
        await expect(field).toBeFocused();
        await expect(field).toHaveAttribute("type", "password");
      }
    }
    await fill(password, "short", "different");
    await page
      .getByRole("button", { name: "Change password", exact: true })
      .click();
    await expect(
      page.getByText("Must be at least 8 characters long."),
    ).toBeVisible();
    await expect(page.getByText("Passwords must match.")).toBeVisible();
    expect(passwordRequests).toBe(0);
    await fill("incorrect-current-password", changedPassword);
    await page.getByLabel("Confirm new password").press("Enter");
    await expect(page.getByRole("alert")).toContainText(
      "Password change was rejected",
    );
    await expect(page.getByLabel("Current password")).toHaveValue("");
    expect((await page.request.get(identityUrl)).status()).toBe(200);
    expect((await signInPeer(password)).status()).toBe(204);
    expect((await peer.request.get(identityUrl)).status()).toBe(200);
    await fill(password, changedPassword);
    await page.getByLabel("Confirm new password").press("Enter");
    await expect(
      page.getByText("Password changed. Your other sessions were signed out."),
    ).toBeVisible();
    expect(passwordRequests).toBe(2);
    await expect(page.getByLabel("New password", { exact: true })).toHaveValue(
      "",
    );
    expect((await page.request.get(identityUrl)).status()).toBe(200);
    expect((await peer.request.get(identityUrl)).status()).toBe(401);
    expect((await signInPeer(password)).status()).toBe(401);
    expect((await signInPeer(changedPassword)).status()).toBe(204);
    for (let explicit = 0; explicit < 2; explicit++) {
      const response = page.waitForResponse(revokeUrl);
      await page
        .getByRole("button", { name: "Sign out other sessions", exact: true })
        .click();
      expect((await response).status()).toBe(204);
      await expect(
        page.getByText("Other sessions signed out.", { exact: true }),
      ).toBeVisible();
      expect((await peer.request.get(identityUrl)).status()).toBe(401);
      expect((await page.request.get(identityUrl)).status()).toBe(200);
    }
    let lostRevoke = 0;
    await page.route(revokeUrl, async (route) => {
      lostRevoke++;
      const response = await route.fetch();
      expect(response.status()).toBe(204);
      await route.fulfill({
        response,
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await page
      .getByRole("button", { name: "Sign out other sessions", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText(
      "Signing out other sessions could not be confirmed",
    );
    expect(lostRevoke).toBe(1);
    await page.unroute(revokeUrl);
    await expect(
      page.getByRole("button", { name: "Change password", exact: true }),
    ).toBeEnabled();
    // Commit restoration of the original password, retaining the rotated cookie,
    // but lose the acknowledgement. Inspection must never claim password success.
    await page.route(changeUrl, async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(204);
      await route.fulfill({
        response,
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await fill(changedPassword, password);
    await page.getByLabel("Confirm new password").press("Enter");
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Your password change could not be confirmed" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Change password", exact: true }),
    ).toBeDisabled();
    expect(passwordRequests).toBe(3);
    expect((await page.request.get(identityUrl)).status()).toBe(200);
    await expect(
      page.getByText("Password changed. Your other sessions were signed out."),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        (values) =>
          [
            ...Object.values(localStorage),
            ...Object.values(sessionStorage),
          ].some((stored) => values.some((value) => stored.includes(value))),
        [password, changedPassword],
      ),
    ).toBe(false);
    await page.screenshot({
      path: "/tmp/task268-security-mobile.png",
      fullPage: true,
    });
    await page.unroute(changeUrl);
    // Prove the password actually changed despite the unknown browser outcome.
    expect((await signInPeer(changedPassword)).status()).toBe(401);
    expect((await signInPeer(password)).status()).toBe(204);
    await fill("transient-unsubmitted-password", "transient-new-password");
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await expect(page.getByLabel("Current password")).toHaveCount(0);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Password", { exact: true }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Security", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Current password")).toHaveValue("");
    await expect(
      page.getByText("Your password change could not be confirmed", {
        exact: false,
      }),
    ).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("link", { name: "Projects", exact: true }).click();
    // This fixture still has no Projects. Await the true-zero replacement and
    // route focus before the next helper opens an Account menu.
    await expect(
      page.getByRole("heading", {
        name: "How would you like to get started?",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "How would you like to get started?" }),
    ).toBeFocused();
    console.log(
      "Local account security passed: real password/session rotation, second-session revocation, explicit convergence, bounded origin/session rejection, unknown outcomes without replay, keyboard/mobile/reflow and logout isolation.",
    );
  } finally {
    page.off("request", count);
    await page.unroute(changeUrl);
    await page.unroute(revokeUrl);
    await peer.close();
  }
}
