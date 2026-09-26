import { spawnSync } from "node:child_process";
import {
  CONFIG_CONTRACT,
  DOPPLER_PROJECT,
  ENVIRONMENTS,
  type EnvironmentName,
  getDerivedCoordinates,
  resolveDopplerConfig,
} from "@vibeeasy/config";

const args = process.argv.slice(2);
const isOffline = args.includes("--offline");
const targetEnv =
  (args.find((a) => !a.startsWith("-")) as EnvironmentName) || "development";

console.log(
  `\n🔍 VibeEasy Configuration Doctor (${isOffline ? "offline mode" : "online mode"})`,
);
console.log(`Checking configuration contract & environment: ${targetEnv}...\n`);

let hasError = false;

// 1. Validate Contract definitions
console.log("1. Validating configuration contract keys and destinations...");
for (const item of CONFIG_CONTRACT) {
  if (
    !item.key ||
    !item.kind ||
    !item.source ||
    !item.owner ||
    item.destinations.length === 0
  ) {
    console.error(`  ❌ Invalid contract item: ${item.key}`);
    hasError = true;
  }
}
console.log(
  `  ✅ Contract contains ${CONFIG_CONTRACT.length} registered configuration keys.`,
);

// 2. Validate committed environments
console.log("\n2. Validating committed environments...");
for (const [envName, envConfig] of Object.entries(ENVIRONMENTS)) {
  try {
    const authUrl = new URL(envConfig.authUrl);
    const platformUrl = new URL(envConfig.platformUrl);
    if (!["http:", "https:"].includes(authUrl.protocol))
      throw new Error("Invalid authUrl protocol");
    if (!["http:", "https:"].includes(platformUrl.protocol))
      throw new Error("Invalid platformUrl protocol");

    const derived = getDerivedCoordinates(envConfig);
    new URL(derived.authIssuerUrl);
    new URL(derived.authJwksUrl);
    new URL(derived.mcpResourceUrl);

    if (!envConfig.githubAppId || !/^\d+$/.test(envConfig.githubAppId)) {
      throw new Error("Invalid numeric githubAppId");
    }
    if (
      !envConfig.githubInstallationId ||
      !/^\d+$/.test(envConfig.githubInstallationId)
    ) {
      throw new Error("Invalid numeric githubInstallationId");
    }
    if (!/^[0-9a-f]{32}$/i.test(envConfig.cloudflareAccountId)) {
      throw new Error("Invalid 32-hex cloudflareAccountId");
    }
  } catch (err) {
    console.error(
      `  ❌ Environment "${envName}" failed validation:`,
      err instanceof Error ? err.message : err,
    );
    hasError = true;
  }
}
if (!hasError) {
  console.log(
    `  ✅ All ${Object.keys(ENVIRONMENTS).length} environments have valid URLs and coordinates.`,
  );
}

// 3. Online Doppler validation
if (!isOffline) {
  console.log(`\n3. Checking Doppler configuration for ${targetEnv}...`);
  const dopplerConfig = resolveDopplerConfig(targetEnv);
  const result = spawnSync(
    "doppler",
    [
      "secrets",
      "--project",
      DOPPLER_PROJECT,
      "--config",
      dopplerConfig,
      "--json",
    ],
    { encoding: "utf8" },
  );

  if (result.status !== 0) {
    console.warn(
      `  ⚠️ Doppler check could not be completed (CLI not logged in or network unavailable).`,
    );
  } else {
    try {
      const secrets = JSON.parse(result.stdout) as Record<
        string,
        { raw?: string; computed?: string }
      >;
      const secretKeys = new Set(Object.keys(secrets));

      // Find required secrets for this environment
      const requiredSecrets = CONFIG_CONTRACT.filter(
        (c) =>
          c.kind === "secret" &&
          c.destinations.some((d) => d.includes("secret")),
      );

      for (const req of requiredSecrets) {
        const val = secrets[req.key]?.computed ?? secrets[req.key]?.raw;
        if (!secretKeys.has(req.key) || !val) {
          console.error(
            `  ❌ Missing secret in Doppler [${dopplerConfig}]: ${req.key}`,
          );
          hasError = true;
        }
      }
      if (!hasError) {
        console.log(
          `  ✅ All required secrets present in Doppler config "${dopplerConfig}".`,
        );
      }
    } catch {
      console.warn("  ⚠️ Could not parse Doppler response.");
    }
  }
}

if (hasError) {
  console.error("\n❌ Configuration Doctor found errors.\n");
  process.exit(1);
} else {
  console.log("\n✅ Configuration Doctor passed successfully.\n");
  process.exit(0);
}
