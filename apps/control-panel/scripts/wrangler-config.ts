import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getEnvironmentConfig } from "@vibeeasy/config";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const environment = process.env.VIBEEASY_ENVIRONMENT;
if (environment !== "development")
  throw new Error(
    "The dashboard currently deploys only against development infrastructure",
  );
const upstream = getEnvironmentConfig(environment);
const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
config.name = "dash-dev";
config.workers_dev = false;
config.vars = {
  DASHBOARD_URL: upstream.dashboardUrl,
  PLATFORM_URL: upstream.platformUrl,
};
config.services = [
  { binding: "PLATFORM", service: upstream.platformServiceName },
];
config.observability = {
  enabled: true,
  logs: { enabled: true, invocation_logs: true, head_sampling_rate: 1 },
};
writeFileSync(
  join(root, "wrangler.generated.jsonc"),
  `${JSON.stringify(config, null, 2)}\n`,
  { mode: 0o600 },
);
