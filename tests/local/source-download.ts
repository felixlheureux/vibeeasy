import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, type Page } from "@playwright/test";
import {
  newUuidV7,
  ProjectResourceSchema,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { DevelopmentSourceBackupService } from "../../apps/platform/src/development-source-backups/service.js";
import { DevelopmentCheckpointLedger } from "../../apps/platform/src/ide/development-checkpoints.js";

/** Real Auth/BFF/Platform/PostgreSQL/local R2; retained genuine native archive.
 * Metadata fixtures do not claim to capture a new Sandbox checkpoint. */
export async function reviewSourceDownload(
  page: Page,
  origin: string,
  databaseUrl: string,
  own: (id: string) => void,
) {
  await page.getByRole("radio", { name: "Basic", exact: true }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByLabel("Project name")
    .fill("Source download local acceptance");
  await page.getByRole("button", { name: "Continue" }).click();
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/projects" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create Project" }).click();
  const project = ProjectResourceSchema.parse(await (await created).json());
  const id = parseProjectId(project.id);
  own(id);
  await expect(page).toHaveURL(`${origin}/projects/${project.id}`);
  await expect(
    page.getByRole("button", { name: "Download source code" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Code", exact: true }).click();
  await expect(page).toHaveURL(`${origin}/projects/${project.id}/code`);
  await expect(
    page.getByRole("button", { name: "Download source code" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Save a checkpoint before downloading."),
  ).toBeVisible();
  const source = resolve(
    "apps/control-panel/test/fixtures/source-download/checkpoint.tar.zst",
  );
  const bytes = await readFile(source);
  const record = {
    id: newUuidV7(),
    dir: "/workspace/project" as const,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    format: "tar+zstd/1" as const,
  };
  const object = `snapshots-local/development-source/v1/${record.id}.tar.zst`;
  const cli = (args: string[]) =>
    execFileSync(
      "corepack",
      [
        "pnpm",
        "exec",
        "wrangler",
        "r2",
        "object",
        ...args,
        "--local",
        "--config",
        "apps/platform/wrangler.jsonc",
      ],
      { stdio: "pipe" },
    );
  const dbHandle = await createConnectedDatabase(databaseUrl);
  const db = dbHandle.db;
  const directory = await mkdtemp(join(tmpdir(), "vibeeasy-391-zip-"));
  let objectOwned = false;
  try {
    objectOwned = true; // Claim before put so even a lost CLI response is cleaned exactly.
    cli(["put", object, "--file", source]);
    const operation = newUuidV7();
    await new DevelopmentSourceBackupService(db).register(
      id,
      operation,
      "b".repeat(40),
      record,
    );
    const ledger = new DevelopmentCheckpointLedger(db);
    const checkpoint = await ledger.stage(id, operation, null);
    await ledger.finalize(id, checkpoint.id);
    const transport = await page.request.get(
      `${origin}/api/projects/${project.id}/source-archive`,
      { headers: { Origin: origin } },
    );
    expect(transport.status()).toBe(200);
    expect(transport.headers()["x-vibeeasy-source-size"]).toBe(
      String(bytes.length),
    );
    expect(transport.headers()["x-vibeeasy-source-sha256"]).toBe(record.sha256);
    expect(
      createHash("sha256")
        .update(await transport.body())
        .digest("hex"),
    ).toBe(record.sha256);
    const before = await db.query.projects.findFirst({
      where: eq(schema.projects.id, id),
    });
    const requests: string[] = [];
    page.on("request", (request) => {
      if (
        new URL(request.url()).pathname.startsWith(
          `/api/projects/${project.id}`,
        )
      )
        requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    for (const width of [1440, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page
        .getByRole("button", { name: "Refresh Project", exact: true })
        .click();
      const button = page.getByRole("button", { name: "Download source code" });
      await expect(button).toBeEnabled();
      await expect(
        page.getByText(
          "Latest saved checkpoint — unsaved changes are not included.",
        ),
      ).toBeVisible();
      expect(
        await button.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const archiveResponse = page.waitForResponse((response) =>
        new URL(response.url()).pathname.endsWith("/source-archive"),
      );
      const downloadEvent = page.waitForEvent("download");
      void downloadEvent.catch(() => {});
      await button.focus();
      await page.keyboard.press("Enter");
      const archive = await archiveResponse;
      expect(archive.status()).toBe(200);
      expect(archive.headers()["x-vibeeasy-source-commit"]).toBe(
        "b".repeat(40),
      );
      await expect(
        page.getByText(
          "Source ZIP prepared. Your browser will save the download.",
          { exact: true },
        ),
      ).toBeVisible();
      const download = await downloadEvent;
      expect(download.suggestedFilename()).toBe(
        "Source-download-local-acceptance-bbbbbbbbbbbb.zip",
      );
      expect(await download.failure()).toBeNull();
      const zip = join(directory, `source-${width}.zip`);
      await download.saveAs(zip);
      execFileSync("python3", [
        "-c",
        'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.read("nested/source.txt")==b"source\\n"\nassert z.read("nested/asset.bin")==bytes([0,255,1,128])\nassert z.read(".env.example")==b"hidden\\n"\nassert not any(".git" in p.split("/") for p in z.namelist())\nassert z.getinfo("run.sh").external_attr>>16 & 0o777 == 0o755\n',
        zip,
      ]);
    }
    const after = await db.query.projects.findFirst({
      where: eq(schema.projects.id, id),
    });
    expect(after?.lastActivityAt).toEqual(before?.lastActivityAt);
    expect(after?.currentDevelopmentCheckpointId).toBe(checkpoint.id);
    expect(
      requests.filter((value) => value.includes("source-archive")),
    ).toHaveLength(3);
    expect(requests.every((value) => value.startsWith("GET "))).toBe(true);
    // No application/runtime/deployment operation is requested by the download.
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "Guide", exact: true }).click();
    console.info(
      "Task 391 real-local source ZIP passed: Auth/BFF/Platform/PostgreSQL/local R2, genuine archive, Python extraction, desktop/375/320px keyboard and no mutation/activity effects.",
    );
  } finally {
    try {
      if (objectOwned) cli(["delete", object]);
    } finally {
      try {
        await dbHandle.close();
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }
  }
}
