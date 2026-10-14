import { setTimeout as waitForRetryAfter } from "node:timers/promises";
import { expect, type Page } from "@playwright/test";
export type Credential = { email: string; password: string };
const browserTimeoutMs = 35000;
const browserExpect = expect.configure({ timeout: browserTimeoutMs });
export async function signup(page: Page, input: Credential) {
  await page.getByRole("link", { name: "Create account", exact: true }).click();
  await browserExpect(
    page.getByRole("heading", { name: "Create account", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Ordinary user");
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill(input.password);
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/sign-up/email" &&
        response.request().method() === "POST",
      { timeout: browserTimeoutMs },
    ),
    page.getByRole("button", { name: "Create account", exact: true }).click(),
  ]);
  expect(response.status()).toBe(200);
  // Compare booleans only: failed assertions must never render a token/body.
  const body = await response.json();
  expect(
    Boolean(
      body.user &&
        body.user.emailVerified === false &&
        !("role" in body.user) &&
        !("project_id" in body.user) &&
        !("bootstrapClaim" in body.user),
    ),
  ).toBe(true);
  await browserExpect(
    page.getByRole("heading", { name: "Notes", exact: true }),
  ).toBeVisible();
  return sessionProof(page, input);
}
export async function sessionProof(page: Page, input: Credential) {
  const result = await page.evaluate(async (email) => {
    const response = await fetch("/api/auth/get-session");
    const body = await response.json();
    return {
      status: response.status,
      matches: body?.user?.email === email,
      ordinary:
        body?.user?.emailVerified === false && !("role" in (body?.user ?? {})),
      id: body?.user?.id,
    };
  }, input.email);
  expect(result.status).toBe(200);
  expect(
    result.matches && result.ordinary && typeof result.id === "string",
  ).toBe(true);
  return result.id as string;
}
export async function openSignup(page: Page) {
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await browserExpect(
    page.getByRole("link", { name: "Create account", exact: true }),
  ).toBeVisible();
  const statuses = await page.evaluate(async () => {
    const health = await fetch("/health");
    const notes = await fetch("/api/notes");
    return {
      health: health.status,
      healthy: JSON.stringify(await health.json()) === '{"status":"ok"}',
      notes: notes.status,
    };
  });
  expect(statuses).toEqual({ health: 200, healthy: true, notes: 401 });
}
// A 429 is a known pre-auth rejection, never an uncertain credential mutation.
// Simulate one explicit user resubmission after the provider-declared backoff.
export async function submitSignIn(page: Page, keyboard: boolean) {
  const submit = async () => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).origin === new URL(page.url()).origin &&
          new URL(response.url()).pathname === "/api/auth/sign-in/email" &&
          response.request().method() === "POST",
        { timeout: browserTimeoutMs },
      ),
      keyboard
        ? page.getByLabel("Password", { exact: true }).press("Enter")
        : page.getByRole("button", { name: "Sign in", exact: true }).click(),
    ]);
    return response;
  };
  let response = await submit();
  if (response.status() === 429) {
    const retryAfter = Number(response.headers()["x-retry-after"]);
    // Pinned Better Auth's sign-in rule is three requests per ten seconds.
    expect(
      Number.isSafeInteger(retryAfter) && retryAfter > 0 && retryAfter <= 10,
    ).toBe(true);
    await browserExpect(page.getByRole("alert")).toHaveText(
      "Too many attempts. Try again later.",
    );
    console.info(
      "APP_AUTH_RATE_LIMIT",
      JSON.stringify({ status: 429, retryAfter }),
    );
    // This is protocol backoff from an observed response, not a readiness sleep.
    await waitForRetryAfter(retryAfter * 1000);
    response = await submit();
  }
  return response.status();
}
export async function login(page: Page, input: Credential) {
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  expect(await submitSignIn(page, true)).toBe(200);
  await browserExpect(
    page.getByRole("heading", { name: "Notes", exact: true }),
  ).toBeVisible();
}
export async function rejectedLogin(page: Page, input: Credential) {
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  expect(await submitSignIn(page, false)).toBe(401);
  await browserExpect(page.getByRole("alert")).toHaveText(
    "Email or password is incorrect.",
  );
}
export async function logout(page: Page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
}
export async function note(page: Page, text: string) {
  await page.getByLabel("What’s on your mind?").fill(text);
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await browserExpect(
    page.getByRole("listitem").filter({ hasText: text }),
  ).toBeVisible();
}
export async function privacy(page: Page, secrets: string[]) {
  expect(
    await page.evaluate((values) => {
      const storage = JSON.stringify({ ...localStorage, ...sessionStorage });
      return values.every((value) => !storage.includes(value));
    }, secrets),
  ).toBe(true);
}
export async function cookieProof(page: Page) {
  const cookies = await page.context().cookies(page.url());
  const local = new URL(page.url()).protocol === "http:";
  const session = cookies.find(
    (cookie) =>
      cookie.name ===
      (local
        ? "vibeeasy-app.session_token"
        : "__Secure-vibeeasy-app.session_token"),
  );
  expect(
    Boolean(
      session?.httpOnly &&
        session.secure === !local &&
        session.sameSite === "Lax" &&
        session.domain === new URL(page.url()).hostname,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => !document.cookie.includes("session_token")),
  ).toBe(true);
}
export async function closed(page: Page) {
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await browserExpect(
    page.getByRole("link", { name: "Create account", exact: true }),
  ).toHaveCount(0);
  const statuses = await page.evaluate(async () => {
    const health = await fetch("/health");
    const notes = await fetch("/api/notes");
    const signup = await fetch("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Closed",
        email: "closed@example.invalid",
        password: "closed-signup-fixture-password",
      }),
    });
    const internal = await fetch("/api/internal/accounts/first-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return {
      health: health.status,
      healthy: JSON.stringify(await health.json()) === '{"status":"ok"}',
      notes: notes.status,
      signup: signup.status,
      internal: internal.status,
    };
  });
  expect(statuses).toMatchObject({
    health: 200,
    healthy: true,
    notes: 401,
    signup: 400,
  });
  expect(statuses.internal >= 400).toBe(true);
}
