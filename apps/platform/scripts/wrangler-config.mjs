import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = dirname(fileURLToPath(import.meta.url));
const root = join(directory, "..");
const mode = process.argv[2];
if (mode !== "local" && mode !== "deploy")
  throw new Error("Expected local or deploy mode");

const configuredId = process.env.VIBEEASY_HYPERDRIVE_ID;
const placeholder = "00000000-0000-0000-0000-000000000000";
const id = configuredId ?? (mode === "local" ? placeholder : "");
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
  throw new Error("VIBEEASY_HYPERDRIVE_ID must be a UUID from OpenTofu output");
if (mode === "deploy" && id === placeholder)
  throw new Error("A real Hyperdrive ID is required for deployment");

const base = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
base.hyperdrive = [{ binding: "HYPERDRIVE", id }];
writeFileSync(
  join(root, "wrangler.generated.jsonc"),
  `${JSON.stringify(base, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(`Generated ${mode} Wrangler config with a Hyperdrive binding`);
