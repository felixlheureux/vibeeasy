import { expect, type Page } from "@playwright/test";
import { newId } from "@vibeeasy/contracts";

/** Compiled production routes, synthetic HTTP failures; no deployed fault routes. */
export async function reviewRecovery(
  page: Page,
  origin: string,
  capture?: (page: Page, name: string) => Promise<void>,
) {
  const id = newId("project");
  const calls: string[] = [];
  let state = "outage";
  let restored = false;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    if (path === "/api/identity") {
      if (state === "outage" && !restored)
        return route.fulfill({ status: 503, json: {} });
      if (state === "expired") return route.fulfill({ status: 401, json: {} });
      if (state === "denied")
        return route.fulfill({
          status: 403,
          contentType: "application/problem+json",
          json: {
            type: "https://vibeeasy.dev/problems/auth.insufficient_scope",
            status: 403,
            code: "auth.insufficient_scope",
            title: "Insufficient permission",
            detail: "Authorize the required access and try again.",
            retry: "after_user_action",
            next_action: "reauthorize",
          },
        });
      return route.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      });
    }
    if (path === "/api/projects") {
      if (state === "read" && !restored)
        return route.fulfill({
          json: { private: "https://signed.invalid/secret" },
        });
      return route.fulfill({
        json: {
          object: "list",
          data: [
            {
              id,
              object: "project",
              name: "Recovery fixture",
              slug: "recovery-fixture",
              database_enabled: false,
              created_at: "2026-10-09T00:00:00Z",
              updated_at: "2026-10-09T00:00:00Z",
              last_activity_at: "2026-10-09T00:00:00Z",
            },
          ],
          has_more: false,
          url: "/v1/projects",
        },
      });
    }
    throw new Error(`Unexpected recovery request: ${request.method()} ${path}`);
  });
  for (const width of [1440, 375, 320, 640]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.addInitScript(
        (value) => localStorage.setItem("vibeeasy-appearance", value),
        theme,
      );
      for (const scenario of [
        "outage",
        "denied",
        "expired",
        "child",
        "missing",
        "read",
      ]) {
        state = scenario;
        restored = false;
        calls.length = 0;
        await page.goto(
          `${origin}/${scenario === "child" ? "?archived=invalid" : scenario === "missing" ? "missing-route" : ""}`,
        );
        const heading =
          scenario === "outage"
            ? "Connection unavailable"
            : scenario === "denied"
              ? "Access unavailable"
              : scenario === "expired"
                ? "Welcome back"
                : scenario === "child"
                  ? "This page could not load"
                  : scenario === "missing"
                    ? "Page not found"
                    : "Projects";
        await expect(
          page.getByRole("heading", { name: heading, exact: true }),
        ).toBeVisible();
        if (scenario === "read")
          await expect(page.getByRole("alert")).toHaveText(
            "Projects could not be loaded. Try again.",
          );
        await expect(page.getByRole("main")).toHaveCount(1);
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true);
        expect(await page.locator("body").innerText()).not.toMatch(
          /signed.invalid|private-stack/,
        );
        if (["outage", "denied", "expired", "missing"].includes(scenario)) {
          await expect(
            page.getByRole("navigation", { name: "Global navigation" }),
          ).toHaveCount(0);
          expect(
            calls.every((call) => call === "GET /api/identity"),
            `${scenario} ${width} ${theme}: ${calls.join(", ")}`,
          ).toBe(true);
        }
        if (scenario === "missing") expect(calls).toEqual([]);
        if (["outage", "child", "read"].includes(scenario)) {
          const retry = page.getByRole("button", {
            name: "Try again",
            exact: true,
          });
          for (let tab = 0; tab < 24; tab++) {
            await page.keyboard.press("Tab");
            if (await retry.evaluate((el) => document.activeElement === el))
              break;
          }
          await expect(retry).toBeFocused();
          expect(
            await retry.evaluate((el) => el.matches(":focus-visible")),
          ).toBe(true);
          expect(
            await retry.evaluate((el) => el.getBoundingClientRect().height),
          ).toBeGreaterThanOrEqual(44);
          await expect
            .poll(() => retry.evaluate((el) => getComputedStyle(el).boxShadow))
            .toContain("0px 0px 0px 3px");
          if (capture && [1440, 320].includes(width))
            await capture(page, `${scenario}-${width}-${theme}`);
          const before = [...calls];
          restored = true;
          await page.keyboard.press("Enter");
          if (scenario === "child") {
            await expect(
              page.getByRole("heading", { name: heading }),
            ).toBeVisible();
            expect(calls).toEqual(before);
            // Real shell exit, not a reload or recovery write.
            if (width >= 768) {
              await page
                .getByRole("link", { name: "Guide", exact: true })
                .click();
              await expect(
                page.getByRole("heading", { name: "Guide", exact: true }),
              ).toBeVisible();
            } else {
              await page
                .getByRole("link", { name: "Control panel", exact: true })
                .click();
              await expect(
                page.getByRole("link", {
                  name: "Recovery fixture",
                  exact: true,
                }),
              ).toBeVisible();
            }
          } else {
            await expect(
              page.getByRole("link", { name: "Recovery fixture", exact: true }),
            ).toBeVisible();
            expect(calls.slice(before.length)).toEqual(
              scenario === "outage"
                ? ["GET /api/identity", "GET /api/projects"]
                : ["GET /api/projects"],
            );
          }
        } else if (capture && width === 320)
          await capture(page, `${scenario}-${width}-${theme}`);
        expect(calls.every((call) => call.startsWith("GET "))).toBe(true);
      }
    }
  }
  expect(errors).toEqual([]);
  await page.unroute(`${origin}/api/**`);
}
