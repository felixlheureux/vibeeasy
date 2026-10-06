import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getEnvironmentConfig,
  productionRoutesBucketName,
} from "@vibeeasy/config";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
if (mode !== "local" && mode !== "deploy")
  throw new Error("Expected local or deploy mode");
const targetEnvironment =
  mode === "local"
    ? "local"
    : (process.env.VIBEEASY_ENVIRONMENT ?? "development");
const envConfig = getEnvironmentConfig(targetEnvironment);

const namespace =
  process.env.VIBEEASY_DISPATCH_NAMESPACE ??
  (mode === "local" ? "vibeeasy-development" : "");
const configuredDomain = process.env.VIBEEASY_APPS_DOMAIN;
if (mode === "deploy" && !configuredDomain)
  throw new Error("VIBEEASY_APPS_DOMAIN is required for deployment");
const domain = envConfig.appsDomain;
if (configuredDomain !== undefined && configuredDomain !== domain)
  throw new Error(
    "VIBEEASY_APPS_DOMAIN must match the selected environment config",
  );
if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(namespace))
  throw new Error(
    "VIBEEASY_DISPATCH_NAMESPACE must name the existing OpenTofu dispatch namespace",
  );
if (
  !/^[a-z0-9.-]+$/.test(domain) ||
  domain.includes("..") ||
  !domain.includes(".")
)
  throw new Error("VIBEEASY_APPS_DOMAIN must be a valid domain");

const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
config.dispatch_namespaces = [{ binding: "DISPATCHER", namespace }];
config.r2_buckets = [
  {
    binding: "PRODUCTION_ROUTES",
    bucket_name: productionRoutesBucketName(envConfig),
  },
];
config.vars = { APPS_DOMAIN: domain };
writeFileSync(
  join(root, "wrangler.generated.jsonc"),
  `${JSON.stringify(config, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(`Generated ${mode} dispatch configuration for ${domain}`);
