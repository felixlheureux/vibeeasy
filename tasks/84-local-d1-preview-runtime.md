# Task 84 — Local D1 Preview Runtime

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make the canonical `DB` binding work in a Project's development preview through supported local Cloudflare D1 simulation with zero real D1 provisioning.

```text
- canonical starter/local runtime config + workspace ensure migration convergence
- <=3 milestones
- one local-runtime/migration failure model
- no durable snapshot/R2 work
```

## Goal

Make a standard VibeEasy Project workspace preview use a Project-isolated local D1-compatible database behind the canonical `env.DB` binding, initialized/migrated from hydrated source under `/workspace/project`, with **no remote D1 database, remote binding, or D1 control-plane credential required during ordinary development**.

## Why now / dependency

Depends on current Project workspace runtime and Task 78 policy. Tasks 85–87 add durable checkpoint snapshots and recovery.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/78-beta-quota-policy-foundation.md
tasks/TEMPLATE.md engineering-quality gate
docs/app-standard.md
docs/testing.md
docs/external-dependency-research.md
canonical starter Worker/Vite/Cloudflare config
workspace prepare/ensure + prepared-state fingerprint code
apps/platform/src/sandbox/processes.ts (`PROJECT_DIR`)
Sandbox image/tool versions
current canonical starter toolchain: Wrangler `4.136.0`, `@cloudflare/vite-plugin` `1.57.0`, Node `24.x` (revalidate exact lockfile/image versions before coding)
```

## Current upstream research — revalidate before implementation

Current Cloudflare local-development contract:

```text
- D1 has fully featured local simulation through Wrangler/Miniflare and the Cloudflare Vite plugin;
- local bindings are simulated by default; remote binding access is opt-in;
- local D1 state persists across dev runs by default; Wrangler supports `--persist-to=<dir>` and the Cloudflare Vite plugin supports `persistState: { path }` for an explicit persistence root;
- `wrangler d1 execute <binding-or-name> --local --persist-to=<dir>` targets that local database;
- `wrangler d1 migrations list/apply <binding-or-name> --local --persist-to=<dir>` is the supported local migration path;
- `wrangler d1 export <binding-or-name> --local --output=<file>` is a supported logical export path for later snapshot work;
- local-data manipulation should go through Wrangler-supported commands rather than private Miniflare storage layout.
```

Authoritative sources:

```text
https://developers.cloudflare.com/d1/best-practices/local-development/
https://developers.cloudflare.com/workers/local-development/bindings-per-env/
https://developers.cloudflare.com/workers/local-development/local-data/
https://developers.cloudflare.com/d1/wrangler-commands/
https://developers.cloudflare.com/d1/reference/migrations/
pinned Wrangler/Vite plugin source/types where config behavior is ambiguous
```

## Current implementation / starting map

Inspect the canonical starter `DB` binding, the exact `vite`/Wrangler command used by the dev server, Project workspace prepare fingerprint, and current migration folder convention.

The product must use one explicit **Project-scoped** persistence root owned by the physical Project workspace/runtime, conceptually under VibeEasy runtime state rather than source-controlled application files. The current supported shape is to pass the same absolute runtime path to the Vite plugin through `cloudflare({ persistState: { path } })` and to every platform-managed Wrangler local-data command through `--persist-to`. The canonical source root is `/workspace/project`; runtime-only DB persistence may live outside that source root but must be deterministically associated with the same Project workspace generation. Do not depend on Cloudflare's default `.wrangler/state/v3/...` location or discover SQLite filenames by globbing.

## Locked decisions / invariants

```text
- canonical generated-application binding remains exactly `DB` in development and production;
- generated application source contains no `if (development) use sqlite` branch;
- ordinary development provisions zero real Cloudflare D1 databases and performs zero remote D1 data/control-plane requests;
- local Cloudflare simulation is the development DB implementation;
- local/remote mode is explicit: all VibeEasy migration/data setup commands include `--local` and the same explicit `--persist-to` root;
- the dev server uses the same local persistence root as migrations/export tooling;
- each Project physical workspace has isolated local D1 persistence; no global shared `.wrangler` state across Projects;
- persistence root is Project runtime state, not Git source and not checkpointed by Git;
- committed migration files under `/workspace/project` are the source of schema evolution; migrations are applied through the supported Wrangler D1 migration mechanism;
- migrations converge before Project workspace `ready` and before starting/reusing a dev server that expects the new schema;
- failed migration blocks ready state and preserves enough diagnostics to identify migration name/phase without logging SQL/data unnecessarily;
- migration/config/tooling changes invalidate prepared state using the existing dependency/prepared fingerprint mechanism;
- do not inspect/copy private Miniflare SQLite files as a product contract.
```

## Implementation decisions still open

```text
- exact Project-scoped persistence-root path inside Sandbox runtime-owned state;
- exact way the runtime-owned absolute persist path is injected into the canonical starter/Vite config without hard-coding a host-specific path in generated source;
- whether the placeholder `database_id` currently present in the starter remains required by Wrangler config validation for local-only use, and how tests prove it can never trigger remote access;
- exact committed migrations directory/name convention from app standard;
- exact safe migration diagnostic fields;
- exact prepared fingerprint inputs (wrangler/vite config, migrations, package/lockfile/tool version where relevant).
```

## Scope

### Expected to change

```text
canonical starter Cloudflare/Vite config
Project workspace prepare/ensure local DB setup + migration phase
prepared-state fingerprint inputs
runtime/image config only if pinned Wrangler CLI availability needs adjustment
focused local D1/migration tests
```

### Do not change in this task

```text
R2/object storage
workspace.checkpoint DB durability
production D1 provisioning
snapshot export/upload/import orchestration
private Miniflare implementation files
```

## External research questions

Before coding verify against the exact pinned toolchain:

```text
1. With pinned Wrangler 4.136.0 + Cloudflare Vite plugin 1.57.0, what exact canonical config keeps the `DB` binding local-only while requiring no provisioned D1 resource?
2. How is one runtime-owned absolute Project persist root supplied through Vite `persistState.path` and every `wrangler d1 ... --local --persist-to=...` command?
3. Does `wrangler d1 migrations apply DB --local --persist-to=...` reliably target the binding in the generated application config under the pinned version?
4. What files/config changes cause local runtime or migrations to need re-prepare/restart?
5. How can a test prove no remote binding/control-plane call occurred rather than merely observing local success?
```

## Engineering proof obligations

Prove:

```text
- `env.DB` works inside the generated preview Worker with no remote D1 database ID/token required;
- each Project/workspace gets a separate explicit local persistence root;
- Vite dev, migration commands, and later export command all resolve the same local database state;
- Project A cannot observe Project B local D1 rows;
- first ensure applies migrations before reporting ready;
- second ensure with unchanged migrations is convergent and does not recreate/reset data;
- adding a migration invalidates prepared state and applies only pending migrations;
- failed migration never marks workspace ready and a corrected migration/retry follows documented D1 migration semantics;
- dev-server restart/HMR within the same physical Project workspace preserves rows;
- physical runtime destruction is allowed to lose uncheckpointed DB state (Task 87 owns restore);
- local/dev execution cannot silently switch to remote D1 through a missing flag/config change;
- no provider D1 credentials/remote IDs are injected into generated application/Sandbox solely for local DB use.
```

# Implementation playbook

## Milestone 1 — explicit isolated local `DB` binding/persistence root

### Deliverable

The canonical starter runs with a local simulated `DB` using one VibeEasy-owned persistence directory per physical Project workspace.

### Implementation direction

Use supported Wrangler/Vite configuration. Make the persistence root an explicit runtime composition value reused by the Cloudflare Vite plugin's `persistState.path` and every Wrangler local command. Prefer runtime/config injection over committing a Sandbox-specific absolute path into the generated Project. Keep Project source under `/workspace/project`. Do not locate Miniflare's generated SQLite file yourself.

### Validate before continuing

Two isolated fixture Projects write distinct values through `env.DB`; same-Project dev restart preserves values; no remote D1 config/network requirement is present.

**Gate:** do not add migration orchestration until all local tools point at the same DB.

## Milestone 2 — ensure-time migration convergence

### Deliverable

Project workspace preparation applies committed pending migrations to the explicit local persistence root before dev server readiness.

### Implementation direction

Use `wrangler d1 migrations list/apply ... --local --persist-to=...` or the exact supported pinned equivalent. Bound it with the existing operation deadline. Capture migration command exit/status only; do not dump customer SQL/data into generic telemetry.

### Validate before continuing

Tests cover first apply, unchanged retry, newly added migration, failed migration, and corrected retry.

## Milestone 3 — prepared-state/runtime regression

### Deliverable

Config/migration fingerprint changes force the minimum necessary re-prepare while ordinary source edits preserve local DB state.

### Validate before continuing

Focused runtime tests prove migration/config changes invalidate preparation and ordinary source edits do not reset the DB.

# Prohibited shortcuts specific to this task

```text
- real/preview remote D1 database for ordinary development;
- `wrangler d1 ...` without explicit `--local` in platform-managed dev setup;
- letting Vite use its default `.wrangler/state` while platform Wrangler commands use a different `--persist-to` root;
- copy/glob `.wrangler/state/v3/d1/*.sqlite` as the application contract;
- per-request migration application inside generated Worker code;
- dev-only database branch in generated application source;
- global persistence directory shared by all Project Sandboxes;
- reset/drop local DB on every ensure to make migrations deterministic;
- arbitrary sleep after migration/dev server start instead of real readiness.
```

# Failure / recovery cases to implement

```text
local persistence root missing on first boot
migration syntax/runtime failure
new migration after prepared workspace
migration command timeout
local DB state corrupt/unreadable
Project config accidentally requests remote binding
physical Sandbox replacement (state may reset here; Task 87 handles durable restore)
```

# Tests

```text
env.DB works locally
per-Project isolation
same-Project row persists through HMR/dev-server restart
migration list/apply replay safe
migration failure blocks ready
migration change invalidates prepared state
no real D1 credential/ID/control-plane call for ordinary dev
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check

# configured provider-side assertion that no Project D1 was provisioned, when available
```

# Documentation impact

Update app-standard/local-development/architecture docs with the explicit local `DB` persistence/migration semantics and canonical `/workspace/project` source root only.

# Acceptance criteria

- [ ] preview backend receives canonical `env.DB` through supported local D1 simulation;
- [ ] one explicit Project-scoped persistence root is shared by dev server and local migration tooling;
- [ ] ordinary development provisions/contacts zero real D1 resources;
- [ ] committed migrations converge before ready and migration/config changes invalidate preparation correctly;
- [ ] same physical Project workspace retains local DB state across normal dev-server lifecycle;
- [ ] generated application code has no development-only database branch;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when local D1 preview works reliably; do not implement durable snapshots.

# Non-goals

```text
- No R2 snapshots.
- No checkpoint DB durability.
- No production D1.
- No private Miniflare storage-layout dependency.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- local D1 mechanism/persist root:
- migration convergence/fingerprint:
- no-remote-D1 proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
