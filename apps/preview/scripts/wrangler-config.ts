import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getEnvironmentConfig } from "@vibeeasy/config";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[2] !== "deploy") throw new Error("Expected deploy mode");
const environment = getEnvironmentConfig(
  process.env.VIBEEASY_ENVIRONMENT ?? "development",
);
if (environment.environment !== "development")
  throw new Error("Preview ingress is configured only for development");
const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
config.vars = {
  APPS_DOMAIN: environment.appsDomain,
  PREVIEW_BASE_HOST: environment.previewDomain,
  PREVIEW_HOST_PREFIX: environment.previewHostPrefix,
};
writeFileSync(
  join(root, "wrangler.generated.jsonc"),
  `${JSON.stringify(config, null, 2)}\n`,
  { mode: 0o600 },
);
console.log("Generated development ingress configuration");
