import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getDerivedCoordinates,
  getEnvironmentConfig,
} from "../../../config/environments.js";

const directory = dirname(fileURLToPath(import.meta.url));
const root = join(directory, "..");
const mode = process.argv[2];
if (mode !== "local" && mode !== "deploy")
  throw new Error("Expected local or deploy mode");

const configuredId = process.env.VIBEEASY_HYPERDRIVE_ID;
const placeholder = "00000000000000000000000000000000";
const id = (configuredId ?? (mode === "local" ? placeholder : "")).replace(
  /-/g,
  "",
);
if (!/^[0-9a-f]{32}$/i.test(id))
  throw new Error(
    "VIBEEASY_HYPERDRIVE_ID must be a 32-hex ID from OpenTofu output",
  );
if (mode === "deploy" && id === placeholder)
  throw new Error("A real Hyperdrive ID is required for deployment");

const targetEnvironment =
  mode === "local"
    ? "local"
    : (process.env.VIBEEASY_ENVIRONMENT ?? "development");
const envConfig = getEnvironmentConfig(targetEnvironment);
const derived = getDerivedCoordinates(envConfig);

const base = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
base.hyperdrive = [{ binding: "HYPERDRIVE", id }];
const release =
  mode === "local"
    ? "local"
    : (process.env.VIBEEASY_RELEASE ??
      execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: root,
        encoding: "utf8",
      }).trim());
if (mode === "deploy" && !/^[0-9a-f]{40}$/.test(release))
  throw new Error("VIBEEASY_RELEASE must be a full Git commit SHA");

if (mode === "deploy") {
  base.minify = true;
  base.workers_dev = true;
  if (targetEnvironment === "development") {
    base.name = "api-dev";
    base.services = [
      ...(base.services ?? []),
      { binding: "AUTH", service: "auth-dev" },
    ];
  }
}

base.vars = {
  ...base.vars,
  BETTER_AUTH_URL: envConfig.authUrl,
  MCP_RESOURCE_URL: derived.mcpResourceUrl,
  AUTH_ISSUER_URL: derived.authIssuerUrl,
  AUTH_JWKS_URL: derived.authJwksUrl,
  GITHUB_ORGANIZATION: envConfig.githubOrganization,
  GITHUB_STARTER_TEMPLATE: envConfig.githubStarterTemplate,
  GITHUB_APP_ID: envConfig.githubAppId,
  GITHUB_APP_INSTALLATION_ID: envConfig.githubInstallationId,
  SANDBOX_SLEEP_AFTER: envConfig.sandboxSleepAfter,
  SANDBOX_HOSTNAME: envConfig.sandboxHostname,
  VIBEEASY_ENVIRONMENT: targetEnvironment,
  VIBEEASY_RELEASE: release,
};

writeFileSync(
  join(root, "wrangler.generated.jsonc"),
  `${JSON.stringify(base, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(`Generated ${mode} Wrangler config with a Hyperdrive binding`);
