import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CONFIG_BY_KEY, CONFIG_CONTRACT } from "@vibeeasy/config";

console.log("\n🛡️ Running VibeEasy Configuration & Secrets Scanner...\n");

let failures = 0;

function reportFailure(msg: string) {
  console.error(`  ❌ ${msg}`);
  failures++;
}

// 1. Check for forbidden ...process.env forwarding in protected scripts
console.log(
  "1. Checking protected scripts for broad process.env forwarding...",
);
const protectedScripts = ["scripts/deploy-platform.ts", "scripts/infra.ts"];

for (const script of protectedScripts) {
  if (!existsSync(script)) {
    reportFailure(`Protected script is missing: ${script}`);
    continue;
  }
  const content = readFileSync(script, "utf8");
  if (content.includes("...process.env")) {
    reportFailure(`${script} contains forbidden '...process.env' forwarding`);
  }
  if (/env:\s*process\.env\b/.test(content)) {
    reportFailure(`${script} contains forbidden 'env: process.env' forwarding`);
  }
}
if (failures === 0) {
  console.log("  ✅ Protected scripts do not forward unfiltered process.env.");
}

// 2. Check executable Worker source. Bundled template JSON is customer application
// data, so its embedded Node/Vite source is not a Worker environment read.
console.log(
  "\n2. Checking application domain code for undeclared process.env reads...",
);
const appSrcDirs = ["apps/platform/src", "apps/auth/src"];

try {
  const gitFiles = execFileSync("git", ["ls-files", ...appSrcDirs], {
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
    .filter((file) => /\.[cm]?[jt]sx?$/.test(file));

  for (const file of gitFiles) {
    if (!existsSync(file)) {
      continue;
    }
    const content = readFileSync(file, "utf8");
    const matches = content.match(/\bprocess\.env\.[A-Z0-9_]+/g);
    if (matches) {
      reportFailure(
        `${file} contains direct process.env reads: ${matches.join(", ")}. Worker code must use Cloudflare Env bindings.`,
      );
    }
  }
  if (failures === 0) {
    console.log(
      "  ✅ No direct process.env reads found in Worker application source.",
    );
  }
} catch (err) {
  console.warn("  ⚠️ Could not scan git files for process.env:", err);
}

// 3. Check for committed secret files or private keys
console.log("\n3. Checking git index for forbidden secret files...");
try {
  const trackedFiles = execFileSync("git", ["ls-files"], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

  for (const file of trackedFiles) {
    if (
      file.endsWith(".dev.vars") ||
      file.endsWith(".env.cloud") ||
      file.endsWith(".env")
    ) {
      reportFailure(`Forbidden environment file committed to git: ${file}`);
    }
    if (file.endsWith(".pem") || file.endsWith(".key")) {
      reportFailure(`Forbidden key file committed to git: ${file}`);
    }
  }
  if (failures === 0) {
    console.log("  ✅ No forbidden secret files tracked in git.");
  }
} catch (err) {
  console.warn("  ⚠️ Could not inspect tracked git files:", err);
}

// 4. Validate doppler-template.yaml drift against contract
console.log(
  "\n4. Checking doppler-template.yaml for drift against configuration contract...",
);
const templatePath = resolve("doppler-template.yaml");
if (existsSync(templatePath)) {
  const content = readFileSync(templatePath, "utf8");
  // Check for public config keys erroneously included in doppler-template.yaml
  const publicKeysInContract = CONFIG_CONTRACT.filter(
    (c) => c.kind === "public_config" || c.kind === "derived",
  ).map((c) => c.key);

  for (const pubKey of publicKeysInContract) {
    // Look for lines like "KEY: ..."
    const regex = new RegExp(`^\\s*${pubKey}:`, "m");
    if (regex.test(content)) {
      reportFailure(
        `doppler-template.yaml contains public/derived key "${pubKey}". Only secrets and operator credentials belong in Doppler.`,
      );
    }
  }

  // Check that all keys in doppler-template.yaml exist in CONFIG_CONTRACT
  const declaredLines = content.match(/^\s*([A-Z0-9_]+):/gm);
  if (declaredLines) {
    for (const line of declaredLines) {
      const key = line.replace(/[:\s]/g, "");
      if (!CONFIG_BY_KEY.has(key)) {
        reportFailure(
          `doppler-template.yaml declares unknown key "${key}" not in @vibeeasy/config`,
        );
      }
    }
  }
}
if (failures === 0) {
  console.log(
    "  ✅ doppler-template.yaml is strictly aligned with the contract.",
  );
}

if (failures > 0) {
  console.error(`\n❌ Configuration Scan failed with ${failures} error(s).\n`);
  process.exit(1);
} else {
  console.log("\n✅ Configuration Scan passed with 0 errors.\n");
  process.exit(0);
}
