import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertDashboardDevelopmentSelection,
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
if (mode !== "cloud" && mode !== "deploy")
  throw new Error("Expected cloud or deploy dashboard configuration");
if (mode === "cloud") assertDashboardDevelopmentSelection("cloud", process.env);
if (mode === "deploy" && process.env.VIBEEASY_ENVIRONMENT !== "development")
  throw new Error("Dashboard deployment targets development only");
const upstream = getEnvironmentConfig("development");
const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
config.name = mode === "deploy" ? "dash-dev" : "vibeeasy-control-panel";
if (mode === "cloud") config.account_id = process.env.CLOUDFLARE_ACCOUNT_ID;
config.workers_dev = false;
// Built documents must pass through the Worker-owned CSP; Vite owns local HTML.
config.assets.run_worker_first = mode === "deploy" ? true : ["/api/*"];
config.vars = {
  DASHBOARD_URL:
    mode === "deploy"
      ? upstream.dashboardUrl
      : dashboardDevelopmentProfile("cloud").dashboardUrl,
  PLATFORM_URL: upstream.platformUrl,
  PREVIEW_BASE_HOST: upstream.previewDomain,
};
config.services = [
  {
    binding: "PLATFORM",
    service: upstream.platformServiceName,
    ...(mode === "cloud" ? { remote: true } : {}),
  },
];
config.observability = {
  enabled: true,
  // Invocation messages include URLs; sensitive request URLs must not be retained.
  logs: { enabled: true, invocation_logs: false, head_sampling_rate: 1 },
};
writeFileSync(
  join(
    root,
    mode === "cloud"
      ? "wrangler.cloud-local.jsonc"
      : "wrangler.generated.jsonc",
  ),
  `${JSON.stringify(config, null, 2)}\n`,
  { mode: 0o600 },
);
