import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import { PostgresFixture } from "../cloud/providers/postgres.ts";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/vibeeasy-postgres")
  throw new Error(
    "Local dashboard smoke requires DATABASE_URL for vibeeasy-postgres",
  );
const authUrl = getEnvironmentConfig("local").authUrl;
const dashboardUrl = dashboardDevelopmentProfile("local").dashboardUrl;
const email = `local-${randomUUID()}@example.invalid`;
const secondEmail = `local-${randomUUID()}@example.invalid`;
const password = `local-${randomUUID()}-${randomUUID()}`;
const postgres = new PostgresFixture({
  databaseUrl,
  destructiveTestsAllowed: true,
});
const browser = await chromium.launch({ headless: true });

try {
  await postgres.admitEmail(email);
  await postgres.admitEmail(secondEmail);
  const signup = await fetch(new URL("/api/auth/sign-up/email", authUrl), {
    method: "POST",
    headers: { Origin: authUrl, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Local dashboard acceptance",
      email,
      password,
    }),
  });
  if (!signup.ok)
    throw new Error(`Local signup failed with HTTP ${signup.status}`);
  const secondSignup = await fetch(
    new URL("/api/auth/sign-up/email", authUrl),
    {
      method: "POST",
      headers: { Origin: authUrl, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Second local dashboard account",
        email: secondEmail,
        password,
      }),
    },
  );
  if (!secondSignup.ok)
    throw new Error(
      `Second local signup failed with HTTP ${secondSignup.status}`,
    );

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.goto(dashboardUrl);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  const signInRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/sign-in")
      signInRequests.push(request.method());
  });
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Invalid email address")).toBeVisible();
  if (signInRequests.length !== 0)
    throw new Error("Invalid local sign-in sent a request");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  try {
    await page.getByRole("heading", { name: "You’re signed in" }).waitFor({
      state: "visible",
      timeout: 10_000,
    });
  } catch {
    const status = (
      await page.request.get(new URL("/api/identity", dashboardUrl).toString())
    ).status();
    const errors = await page
      .locator('[data-slot="field-error"]')
      .allTextContents();
    throw new Error(
      `Local sign-in did not establish a session: requests=${signInRequests.length}, identity=${status}, errors=${errors.join(";")}`,
    );
  }
  if (signInRequests.length !== 1)
    throw new Error(
      `Expected one local sign-in request, received ${signInRequests.length}`,
    );
  const identity = await page.request.get(
    new URL("/api/identity", dashboardUrl).toString(),
  );
  if (identity.status() !== 200)
    throw new Error("Local identity read was not authorized");
  const firstScope = ((await identity.json()) as { accountScope: string })
    .accountScope;
  if (!/^[0-9a-f]{64}$/.test(firstScope))
    throw new Error("Local identity lacks a verified opaque account scope");
  const cookies = await context.cookies(dashboardUrl);
  if (
    !cookies.some(
      (cookie) => cookie.name.includes("better-auth") && cookie.httpOnly,
    )
  )
    throw new Error("Local session cookie was not HttpOnly");
  if (
    (await context.cookies("http://localhost:5173")).some((cookie) =>
      cookie.name.includes("better-auth"),
    )
  )
    throw new Error(
      "Local session cookie crossed into the cloud-backed loopback host",
    );
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  if (
    (
      await page.request.get(new URL("/api/identity", dashboardUrl).toString())
    ).status() !== 401
  )
    throw new Error("Local sign-out did not revoke the session");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("incorrect-local-test-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Sign in failed");
  if ((await page.getByLabel("Password").inputValue()) !== "")
    throw new Error("Failed local sign-in retained a password in the form");
  if (
    (
      await page.request.get(new URL("/api/identity", dashboardUrl).toString())
    ).status() !== 401
  )
    throw new Error("Failed local sign-in established a session");
  await page.getByLabel("Email").fill(secondEmail);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "You’re signed in" }),
  ).toBeVisible();
  const secondIdentity = await page.request.get(
    new URL("/api/identity", dashboardUrl).toString(),
  );
  if (
    secondIdentity.status() !== 200 ||
    ((await secondIdentity.json()) as { accountScope: string }).accountScope ===
      firstScope
  )
    throw new Error("Local account switch reused the previous identity scope");
  await context.close();
  console.log(
    "Local dashboard auth/read browser smoke passed (Chromium, 1280x720).",
  );
} finally {
  await browser.close();
  try {
    try {
      await postgres.cleanup({ userEmail: secondEmail });
    } finally {
      await postgres.cleanup({ userEmail: email });
    }
  } finally {
    await postgres.close();
  }
}
