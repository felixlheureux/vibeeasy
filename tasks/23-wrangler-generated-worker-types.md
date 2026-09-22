# Task 23 — Make Wrangler Generated Worker Types Authoritative

**Priority: P1 — execute before Task 12 real-cloud golden E2E**

## Goal

Make the platform Worker's TypeScript environment/runtime types derive from the same Wrangler configuration that VibeEasy actually runs, and remove the duplicate `@cloudflare/workers-types` + handwritten full `Env` contract.

The desired source-of-truth chain is:

```text
apps/platform/wrangler.jsonc
        +
apps/platform/scripts/wrangler-config.mjs
        ↓
apps/platform/wrangler.generated.jsonc
        ↓
wrangler types
        ↓
apps/platform/worker-configuration.d.ts
        ↓
TypeScript / IDE / CI
```

`worker-configuration.d.ts` is a committed generated derivative for developer/CI ergonomics. Wrangler configuration remains the source of truth.

This follows Cloudflare's current Worker TypeScript guidance: generate runtime + binding types with `wrangler types` so they match the Worker's compatibility date, compatibility flags, and bindings; use `wrangler types --check` in CI to detect drift; prefer generated runtime types over `@cloudflare/workers-types` for Worker applications.

## Why this is needed

The repository currently has three partially overlapping Worker type definitions:

```text
@cloudflare/workers-types
apps/platform/src/env.ts
apps/platform/worker-configuration.d.ts
```

The generated file is also currently produced by plain:

```text
wrangler types
```

which reads the base `wrangler.jsonc` rather than the generated configuration used by `wrangler dev`/deployment.

That means the committed generated `Env` can omit bindings injected by `scripts/wrangler-config.mjs`, especially:

```text
HYPERDRIVE
VIBEEASY_ENVIRONMENT
VIBEEASY_RELEASE
```

Do not preserve that split-brain configuration.

## Current configuration model to preserve

The base file owns stable Worker configuration:

```text
apps/platform/wrangler.jsonc
```

including:

```text
compatibility date/flags
containers
Durable Object bindings/migrations
secrets.required
ordinary vars
```

The generator owns values/bindings that must be materialized per local/deploy invocation:

```text
apps/platform/scripts/wrangler-config.mjs
```

currently including:

```text
HYPERDRIVE binding
VIBEEASY_ENVIRONMENT
VIBEEASY_RELEASE
```

The runtime commands consume:

```text
apps/platform/wrangler.generated.jsonc
```

Do not create another independent list of bindings or secret names in the type-generation scripts.

## 1. Generate types from the actual generated Wrangler config

Change the platform type-generation command so it first generates the local Wrangler config and then runs `wrangler types` against that exact file.

Conceptual shape:

```text
node scripts/wrangler-config.mjs local
wrangler types --config wrangler.generated.jsonc --strict-vars=false
```

Use the installed Wrangler version and verify exact CLI syntax rather than blindly copying this example.

### `--strict-vars=false`

Use non-literal types for ordinary `vars` unless current Wrangler behavior provides a stronger reason not to.

For example, the generated contract should describe:

```ts
BETTER_AUTH_URL: string;
SANDBOX_SLEEP_AFTER: string;
VIBEEASY_ENVIRONMENT: string;
VIBEEASY_RELEASE: string;
```

rather than treating local values such as `"http://localhost:8787"`, `"2m"`, or `"local"` as universal compile-time production types.

The type generator must still include runtime types (`include-runtime` remains enabled) and environment/binding types.

## 2. Commit `worker-configuration.d.ts`

Keep:

```text
apps/platform/worker-configuration.d.ts
```

tracked in Git.

Do **not** add it to `.gitignore`.

The large generated runtime section is expected; it reflects the configured workerd runtime APIs for the compatibility date/flags and replaces the application-level need for `@cloudflare/workers-types`.

Do not manually edit the generated declaration file.

Regenerate it only through the canonical package script.

## 3. Migrate off `@cloudflare/workers-types`

Remove:

```text
@cloudflare/workers-types
```

from `apps/platform` dev dependencies and update the lockfile.

Remove it from `apps/platform/tsconfig.json`.

Keep `@types/node` because the Worker uses `nodejs_compat`.

Keep `@cloudflare/vitest-plugin/types` if the current runtime-test configuration still requires it.

The platform TypeScript config should include the generated declaration in the Cloudflare-recommended manner, conceptually:

```json
{
  "compilerOptions": {
    "types": [
      "./worker-configuration.d.ts",
      "node",
      "@cloudflare/vitest-plugin/types"
    ]
  }
}
```

Verify the exact setup with the installed TypeScript/Wrangler/Vitest plugin versions and avoid duplicate global Worker declarations.

## 4. Remove the handwritten full Worker `Env` duplicate

`apps/platform/src/env.ts` currently manually repeats the Worker binding contract.

Once generated types are correct, do not keep a second complete declaration that humans/agents must synchronize with Wrangler.

Prefer reducing the module to a thin alias such as:

```ts
export type Env = Cloudflare.Env;
```

or deleting the module and using the generated `Env`/`Cloudflare.Env` directly if that produces a cleaner import structure without spreading globals awkwardly through application code.

Choose the smallest clear solution.

If a genuine VibeEasy-specific refinement cannot be represented by Wrangler-generated bindings, keep only that narrow refinement rather than reconstructing the full environment interface.

Do not manually redeclare:

```text
HYPERDRIVE
Sandbox
APP_COORDINATOR
secret bindings
ordinary vars
```

when Wrangler already generates them.

## 5. Add generated-type drift checking to the normal validation path

Add a check command using current Wrangler's:

```text
wrangler types --check
```

against the same generated Wrangler configuration and the committed `worker-configuration.d.ts`.

For example, the package may expose:

```text
types        → regenerate canonical types
types:check  → generate config + verify committed types are current
```

Integrate `types:check` into the ordinary `corepack pnpm check` path, preferably through the platform `typecheck` script or another existing canonical validation path rather than creating a parallel CI-only workflow.

The intended behavior is:

```text
Wrangler config changes
→ generated declaration becomes stale
→ normal CI fails
→ developer runs pnpm --filter @vibeeasy/platform types
→ commits regenerated declaration
```

CI should not silently rewrite the committed file and then pass. It should detect drift.

## 6. Verify the generated contract includes the real runtime bindings

After regeneration, explicitly verify the committed generated declaration includes at least:

```text
HYPERDRIVE
Sandbox
APP_COORDINATOR
BETTER_AUTH_SECRET
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
BETTER_AUTH_URL
GITHUB_ORGANIZATION
GITHUB_STARTER_TEMPLATE
SANDBOX_SLEEP_AFTER
SANDBOX_HOSTNAME
VIBEEASY_ENVIRONMENT
VIBEEASY_RELEASE
```

Do not add bindings to production code solely to satisfy this list; reconcile against the actual current Wrangler config/generator if the repository legitimately changed before implementation.

## 7. Preserve the local/deploy configuration boundary

Type generation is allowed to use the generated **local** configuration because it needs concrete bindings without requiring real cloud infrastructure.

Do not require:

```text
real Hyperdrive ID
Cloudflare credentials
production secrets
real provider access
```

to generate or check Worker types.

The local generator's placeholder Hyperdrive ID exists for this purpose.

Do not weaken deploy-time validation requiring a real Hyperdrive ID for actual deployment.

## Tests / verification

Run at minimum:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform types:check
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

Also verify:

```text
worker-configuration.d.ts is tracked
@cloudflare/workers-types is absent from package.json/lockfile/tsconfig
worker-configuration.d.ts contains HYPERDRIVE and generated runtime types
changing a Wrangler binding makes types:check fail until regeneration
```

The drift test may be demonstrated locally without committing an intentionally stale generated file.

## Documentation impact

Update `docs/local-development.md` so developers know:

```text
pnpm --filter @vibeeasy/platform types
```

regenerates the committed Worker contract after Wrangler configuration changes.

Update `AGENTS.md` only if needed to lock in the durable rule that:

> Worker bindings/runtime APIs are typed from committed `wrangler types` output generated from the actual generated Wrangler config; do not introduce a second handwritten complete Env contract or re-add `@cloudflare/workers-types` to the platform Worker.

Do not add volatile generated binding lists to architecture docs.

## Acceptance criteria

- `worker-configuration.d.ts` remains committed;
- it is generated from `wrangler.generated.jsonc`, not the incomplete base config alone;
- generated vars are not incorrectly frozen to local literal values;
- generated types include Hyperdrive and the other actual platform bindings;
- `@cloudflare/workers-types` is removed from the platform Worker;
- TypeScript consumes the generated runtime/binding declaration;
- the handwritten full `Env` duplication is removed or reduced to a thin alias/refinement;
- `types:check` detects stale committed generated types;
- ordinary `corepack pnpm check` includes generated-type drift validation;
- no real cloud credentials/resources are needed for generation/checking;
- runtime tests and full check pass.

## Non-goals

- No Worker runtime/provider migration.
- No compatibility-date upgrade solely for this task.
- No Wrangler major-version upgrade.
- No change to Sandbox, Durable Object, Hyperdrive, auth, MCP, or deployment behavior.
- No deletion/ignoring of the generated declaration file.
- No generic environment/config framework.
- No new secret-management system.
