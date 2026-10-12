import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";

const directory = dirname(fileURLToPath(import.meta.url));
const root = join(directory, "..");
const mode = process.argv[2];
if (mode !== "local" && mode !== "types" && mode !== "deploy")
  throw new Error("Expected local, types or deploy mode");

const configuredId =
  mode === "types" ? undefined : process.env.VIBEEASY_HYPERDRIVE_ID;
const placeholder = "00000000000000000000000000000000";
const id = (configuredId ?? (mode !== "deploy" ? placeholder : "")).replace(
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
  mode !== "deploy"
    ? "local"
    : (process.env.VIBEEASY_ENVIRONMENT ?? "development");
const envConfig = getEnvironmentConfig(targetEnvironment);
const derived = getDerivedCoordinates(envConfig);

const base = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
base.hyperdrive = [{ binding: "HYPERDRIVE", id }];
const oauthKvId =
  mode === "deploy" ? process.env.VIBEEASY_OAUTH_KV_ID : placeholder;
if (
  !oauthKvId ||
  !/^[0-9a-f]{32}$/i.test(oauthKvId) ||
  (mode === "deploy" && oauthKvId === placeholder)
) {
  throw new Error(
    "VIBEEASY_OAUTH_KV_ID must be a real 32-hex ID from OpenTofu output for deployment",
  );
}
base.kv_namespaces = [{ binding: "OAUTH_KV", id: oauthKvId }];
const release =
  mode !== "deploy"
    ? "local"
    : (process.env.VIBEEASY_RELEASE ??
      execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: root,
        encoding: "utf8",
      }).trim());
if (mode === "deploy" && !/^[0-9a-f]{40}$/.test(release))
  throw new Error("VIBEEASY_RELEASE must be a full Git commit SHA");

if (mode === "deploy") {
  base.upload_source_maps = true;
  base.secrets.required.push("SENTRY_AUTH_DSN");
  base.minify = true;
  base.workers_dev = targetEnvironment !== "development";
  if (targetEnvironment === "development") {
    base.name = "auth-dev";
  }
}

base.vars = {
  ...base.vars,
  BETTER_AUTH_URL: envConfig.authUrl,
  MCP_RESOURCE_URL: derived.mcpResourceUrl,
  VIBEEASY_ENVIRONMENT: targetEnvironment,
  VIBEEASY_RELEASE: release,
};
if (mode === "local") {
  const url = new URL(envConfig.authUrl);
  base.dev = {
    ip: url.hostname,
    port: Number(url.port),
    local_protocol: "http",
  };
}

writeFileSync(
  join(
    root,
    mode === "deploy" ? "wrangler.generated.jsonc" : `wrangler.${mode}.jsonc`,
  ),
  `${JSON.stringify(base, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(
  `Generated ${mode} Wrangler config with Hyperdrive and OAuth KV bindings`,
);
