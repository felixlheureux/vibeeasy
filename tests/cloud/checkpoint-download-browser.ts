import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { type Browser, firefox } from "@playwright/test";
import { expect } from "vitest";

/** Task-392 owned Firefox proof. macOS 27 cannot start the pinned Firefox
 * profile (Task 391); use the same official Linux browser without host changes.
 * Mount only installed JS dependencies read-only, never source or credentials.
 */
export async function withSourceDownloadFirefox(
  runId: string,
  action: (browser: Browser) => Promise<void>,
) {
  let browser: Browser | undefined;
  const name = `vibeeasy-392-firefox-${runId}`;
  const docker = (args: string[]) =>
    execFileSync("docker", args, { encoding: "utf8", stdio: "pipe" }).trim();
  let attempted = false;
  try {
    if (process.platform === "darwin") {
      const image = "mcr.microsoft.com/playwright:v1.63.0-noble";
      docker(["image", "inspect", image, "--format", "{{.Id}}"]);
      attempted = true;
      docker([
        "run",
        "-d",
        "--rm",
        "--init",
        "--name",
        name,
        "--user",
        "pwuser",
        "--workdir",
        "/work",
        "-v",
        `${resolve("node_modules")}:/work/node_modules:ro`,
        "-p",
        "127.0.0.1::3000",
        image,
        "node",
        "-e",
        "require('@playwright/test').firefox.launchServer({host:'0.0.0.0',port:3000,wsPath:'source-download'}).then(s=>console.log(s.wsEndpoint()))",
      ]);
      await expect
        .poll(() => docker(["logs", name]).includes("/source-download"), {
          timeout: 30_000,
          interval: 250,
        })
        .toBe(true);
      const port = docker(["port", name, "3000/tcp"]);
      if (!/^127\.0\.0\.1:\d+$/.test(port))
        throw new Error("FIXTURE: Firefox endpoint is not loopback-only");
      browser = await firefox.connect(`ws://${port}/source-download`);
    } else {
      browser = await firefox.launch();
    }
    await action(browser);
  } finally {
    try {
      await browser?.close();
    } finally {
      if (attempted) {
        const exists = docker(["ps", "-aq", "--filter", `name=^/${name}$`]);
        if (exists) docker(["rm", "-f", exists]);
        expect(docker(["ps", "-aq", "--filter", `name=^/${name}$`])).toBe("");
      }
    }
  }
}
