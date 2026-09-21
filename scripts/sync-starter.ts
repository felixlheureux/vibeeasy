import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const token = process.env.GITHUB_TOKEN;
const organization = process.env.GITHUB_ORGANIZATION ?? "vibeeasy";
if (!token) {
  throw new Error(
    "GITHUB_TOKEN must be a short-lived token with access to the starter repository",
  );
}
if (!/^[A-Za-z0-9-]+$/.test(organization)) {
  throw new Error("GITHUB_ORGANIZATION is invalid");
}

const source = resolve("templates/starter");
const temporary = mkdtempSync(join(tmpdir(), "vibeeasy-starter-"));
const checkout = join(temporary, "checkout");
const askpass = join(temporary, "askpass.sh");
writeFileSync(
  askpass,
  '#!/bin/sh\ncase "$1" in *Username*) printf "x-access-token";; *) printf "%s" "$VIBEEASY_GIT_TOKEN";; esac\n',
  { mode: 0o700 },
);

const gitEnv = {
  ...process.env,
  GIT_ASKPASS: askpass,
  GIT_TERMINAL_PROMPT: "0",
  VIBEEASY_GIT_TOKEN: token,
};

function git(cwd: string, args: string[], allowDifference = false): number {
  const result = spawnSync("git", args, { cwd, env: gitEnv, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status === 0 || (allowDifference && result.status === 1))
    return result.status;
  throw new Error(
    `git ${args[0]} failed with status ${result.status ?? "unknown"}`,
  );
}

try {
  // Git handles objects, commits and transport; this script only synchronizes files.
  git(temporary, [
    "clone",
    `https://github.com/${organization}/starter.git`,
    checkout,
  ]);
  git(checkout, ["checkout", "main"]);
  for (const entry of readdirSync(checkout)) {
    if (entry !== ".git")
      rmSync(join(checkout, entry), { recursive: true, force: true });
  }
  const excluded = new Set([
    ".git",
    ".env",
    ".dev.vars",
    ".wrangler",
    "dist",
    "node_modules",
  ]);
  for (const entry of readdirSync(source)) {
    if (excluded.has(entry)) continue;
    cpSync(join(source, entry), join(checkout, entry), {
      recursive: true,
      errorOnExist: true,
      filter: (path) => !excluded.has(path.split("/").at(-1) ?? ""),
    });
  }
  git(checkout, ["add", "-A"]);
  if (git(checkout, ["diff", "--cached", "--quiet"], true) === 0) {
    console.log("Starter template is already current");
  } else {
    git(checkout, [
      "-c",
      "user.name=VibeEasy",
      "-c",
      "user.email=platform@vibeeasy.dev",
      "commit",
      "-m",
      "Sync starter template",
    ]);
    git(checkout, ["push", "origin", "main"]);
    console.log("Starter template synchronized");
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
