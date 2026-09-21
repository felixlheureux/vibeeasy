import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
if (mode !== "local" && mode !== "deploy")
  throw new Error("Expected local or deploy mode");

const namespace =
  process.env.VIBEEASY_DISPATCH_NAMESPACE ??
  (mode === "local" ? "vibeeasy-development" : "");
const domain =
  process.env.VIBEEASY_APPS_DOMAIN ??
  (mode === "local" ? "apps.localhost" : "");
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
config.vars = { APPS_DOMAIN: domain };
writeFileSync(
  join(root, "wrangler.generated.jsonc"),
  `${JSON.stringify(config, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(`Generated ${mode} dispatch configuration for ${domain}`);
