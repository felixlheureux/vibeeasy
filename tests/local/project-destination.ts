import { expect, type Page } from "@playwright/test";
import { ProjectResourceSchema, parseProjectId } from "@vibeeasy/contracts";

/** Actual dashboard → session BFF → Platform → PostgreSQL, without request mocking. */
export async function reviewProjectDestination(
  page: Page,
  origin: string,
  own: (id: string) => void,
) {
  const idea = "Synthetic private idea <script>meal planner</script>";
  const writes: string[] = [];
  const bodies: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() !== "GET" &&
      new URL(request.url()).pathname.startsWith("/api/projects")
    ) {
      writes.push(new URL(request.url()).pathname);
      bodies.push(request.postData() ?? "");
    }
  });
  await expect(page).toHaveURL(`${origin}/projects/new`);
  await page.getByRole("link", { name: "Choose the setup myself" }).click();
  await page.getByRole("radio", { name: "Basic", exact: true }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Project name").fill("Destination acceptance");
  await page.getByLabel("What do you want to build? (optional)").fill(idea);
  await page.getByRole("button", { name: "Continue" }).click();
  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/projects" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create Project" }).press("Enter");
  const response = await responsePromise;
  expect(response.status()).toBe(201);
  const project = ProjectResourceSchema.parse(await response.json());
  own(parseProjectId(project.id));
  const path = `${origin}/projects/${project.id}`;
  await expect(page).toHaveURL(path);
  await expect(
    page.getByRole("heading", { name: project.name, exact: true }),
  ).toBeFocused();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Project created. Continue with your assistant." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open Project", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Synthetic private idea/)).toBeVisible();
  expect(project.description).toBe(idea);
  expect(JSON.parse(bodies[0] ?? "{}").description).toBe(idea);
  expect(
    await page.evaluate(() => JSON.stringify(history.state)),
  ).not.toContain(idea);
  expect(
    await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    ),
  ).not.toContain(idea);
  await expect(page.locator("main script")).toHaveCount(0);
  await contextClipboard();
  await page.getByRole("button", { name: "Copy prompt" }).click();
  await expect(
    page.getByText("Copied—paste it into your assistant."),
  ).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(JSON.stringify(idea));
  expect(copied).toContain(project.id);
  expect(copied).toContain(JSON.stringify(project.name));
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(page.getByText(/Synthetic private idea/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.screenshot({
    path: "/tmp/task365-destination-mobile.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Live · Public" }).click();
  await expect(page.getByText(/Synthetic private idea/)).toHaveCount(0);
  await page.getByRole("link", { name: "Working · Private" }).click();
  await page.getByRole("button", { name: "Refresh Project" }).click();
  await expect(page.getByText(/Synthetic private idea/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Copy prompt" })).toBeVisible();
  await expect(page.getByText(/Synthetic private idea/)).toBeVisible();
  await expect(
    page.getByText("Project created. Continue with your assistant."),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Copy prompt" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    JSON.stringify(idea),
  );
  await page.goto(`${origin}/projects/new?project_id=${project.id}`);
  await expect(page).toHaveURL(path);
  await expect(
    page.getByText("Project created. Continue with your assistant."),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "Guide and troubleshooting", exact: true })
    .click();
  await page.goBack();
  await expect(page).toHaveURL(path);
  await page.goForward();
  await expect(
    page.getByRole("heading", { name: "Guide", exact: true }),
  ).toBeVisible();
  expect(writes).toEqual(["/api/projects"]);
  console.log(
    "Real-local destination proof passed: one BFF/PostgreSQL create, canonical Project URL/focus/announcement, private prompt, same-Project tabs/revalidation, refresh/legacy/Back/Forward, 320px reflow; no compute mutations. Owned cleanup follows.",
  );
  return project;

  async function contextClipboard() {
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  }
}
