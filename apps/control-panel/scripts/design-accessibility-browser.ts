import { readFile } from "node:fs/promises";
import { expect, type Locator, type Page } from "@playwright/test";

const source = await readFile(
  new URL("../../../packages/ui/theme.css", import.meta.url),
  "utf8",
);
const roles = [
  ["foreground", "background", 4.5],
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["primary-foreground", "primary-hover", 4.5],
  ["secondary-foreground", "secondary", 4.5],
  ["popover-foreground", "popover", 4.5],
  ["sidebar-foreground", "sidebar", 4.5],
  ["sidebar-accent-foreground", "sidebar-accent", 4.5],
  ["sidebar-ring", "sidebar", 3],
  ["ring", "card", 3],
  ["input", "background", 3],
  ...["success", "warning", "danger", "information", "neutral"].map(
    (status) => [`status-${status}-foreground`, `status-${status}`, 4.5],
  ),
] as const;

/** Selected semantic roles, not a claim of whole-page WCAG certification. */
export async function reviewCompiledTheme(
  page: Page,
  systemAppearance = false,
) {
  const dark = await page
    .locator("html")
    .evaluate(
      (html, systemAppearance) =>
        systemAppearance
          ? matchMedia("(prefers-color-scheme: dark)").matches
          : html.classList.contains("dark"),
      systemAppearance,
    );
  const block = source.match(
    dark ? /\.dark\s*\{([^}]+)\}/ : /:root\s*\{([^}]+)\}/,
  )?.[1];
  if (!block) throw new Error("Missing canonical theme block");
  const expected: Record<string, string> = Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [
      match[1] ?? "",
      match[2]?.trim() ?? "",
    ]),
  );
  const result = await page.evaluate(
    ({ expected, roles }) => {
      const probe = document.createElement("span");
      document.body.appendChild(probe);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Missing sRGB contrast probe");
      const colors = {
        color(value: string) {
          probe.style.color = value;
          return getComputedStyle(probe).color;
        },
        luminance(value: string) {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = value;
          ctx.fillRect(0, 0, 1, 1);
          const pixel = ctx.getImageData(0, 0, 1, 1).data;
          if (pixel[3] !== 255)
            throw new Error(`Transparent contrast role: ${value}`);
          const linear = Array.from(pixel.slice(0, 3), (channel) => {
            const c = channel / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return (
            0.2126 * (linear[0] ?? 0) +
            0.7152 * (linear[1] ?? 0) +
            0.0722 * (linear[2] ?? 0)
          );
        },
      };
      try {
        return {
          mismatches: Object.entries(expected)
            .filter(([name]) => name !== "--radius")
            .filter(
              ([name, value]) =>
                colors.color(`var(${name})`) !== colors.color(value),
            )
            .map(([name]) => name),
          contrast: roles.map(([foreground, background, minimum]) => {
            const a = colors.luminance(colors.color(`var(--${foreground})`));
            const b = colors.luminance(colors.color(`var(--${background})`));
            return {
              pair: `${foreground}/${background}`,
              ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
              minimum,
            };
          }),
        };
      } finally {
        probe.remove();
      }
    },
    { expected, roles },
  );
  expect(
    result.mismatches,
    "Compiled CSS must match canonical theme.css",
  ).toEqual([]);
  expect(
    result.contrast.filter(({ ratio, minimum }) => ratio < Number(minimum)),
    `${dark ? "dark" : "light"} semantic contrast failures`,
  ).toEqual([]);
}

export async function reviewAccessibleShell(page: Page) {
  await reviewCompiledTheme(page);
  await reviewElementTokens(
    page.locator("body header").first(),
    "sidebar",
    "sidebar-foreground",
  );
  const account = page.getByRole("button", { name: "Account", exact: true });
  await account.click();
  await reviewElementTokens(
    page.getByRole("menu"),
    "popover",
    "popover-foreground",
  );
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
  try {
    await account.focus();
    await expect(account).toHaveCSS("outline-style", "solid");
    await expect(account).toHaveCSS("outline-width", "2px");
    // The shared reduced-motion rule keeps lifecycle events with 0.01ms.
    await expect(account).toHaveCSS("transition-duration", "1e-05s");
    const bounds = await account.boundingBox();
    const viewport = page.viewportSize();
    expect(
      bounds &&
        viewport &&
        bounds.x >= 0 &&
        bounds.y >= 0 &&
        bounds.x + bounds.width <= viewport.width &&
        bounds.y + bounds.height <= viewport.height,
      "Focused utility stays within viewport",
    ).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(account).toBeFocused();
  } finally {
    await page.emulateMedia({
      reducedMotion: "no-preference",
      forcedColors: "none",
    });
  }
}

export async function reviewElementTokens(
  element: Locator,
  background: string,
  foreground: string,
) {
  await expect
    .poll(() =>
      element.evaluate(
        (element, { background, foreground }) => {
          const probe = document.createElement("span");
          probe.style.backgroundColor = `var(--${background})`;
          probe.style.color = `var(--${foreground})`;
          document.body.appendChild(probe);
          try {
            const actual = getComputedStyle(element);
            const expected = getComputedStyle(probe);
            return (
              actual.backgroundColor === expected.backgroundColor &&
              actual.color === expected.color
            );
          } finally {
            probe.remove();
          }
        },
        { background, foreground },
      ),
    )
    .toBe(true);
}
