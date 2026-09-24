# Task 84 — Local D1 Preview Runtime

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make the canonical `DB` binding work in development preview through supported local Cloudflare D1 simulation with zero real D1 provisioning.

```text
- starter/runtime local D1 config + workspace ensure migration convergence
- <=3 milestones
- one local-runtime/migration failure model
- no durable snapshot/R2 work
```

## Goal

Make a standard VibeEasy workspace preview use local D1-compatible storage behind `env.DB`, initialized/migrated from durable source, without creating or contacting a real app D1 resource.

## Why now / dependency

Depends on current workspace runtime and Task 78 policy. Tasks 85–87 add durable checkpoint snapshots and recovery.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
docs/app-standard.md
docs/external-dependency-research.md
starter Worker/Vite/Drizzle config
workspace prepare/ensure runtime
pinned Wrangler/Cloudflare Vite plugin versions
```

## Current implementation / starting map

Inspect the canonical starter `DB` binding, Vite/Cloudflare plugin config, workspace prepare fingerprint, and current migration tooling. Do not couple product logic to private `.wrangler/state` layout.

## Locked decisions / invariants

```text
- canonical app binding remains `DB` in dev and prod;
- ordinary development creates zero real Cloudflare D1 databases;
- generated app code contains no development-only DB branch;
- use supported local Cloudflare/Wrangler D1 persistence mechanism;
- local state is isolated per app/workspace;
- committed migrations from hydrated source converge before workspace is reported ready;
- migration failure prevents ready state and maps to safe canonical error.
```

## Implementation decisions still open

```text
- exact supported local persistence-root/config mechanism in pinned toolchain;
- exact local migration command/API;
- exact prepare-fingerprint inputs required for DB config/migrations.
```

## Scope

### Expected to change

```text
canonical starter Cloudflare/Vite config
workspace prepare/ensure local DB setup
runtime/image config if needed
focused local D1/migration tests
```

### Do not change in this task

```text
R2/object storage
workspace.checkpoint semantics
production D1 provisioning
snapshot export/import
```

## External research questions

Verify current pinned Wrangler/Vite plugin supported local D1 binding/persistence/migration configuration. Do not implement from Miniflare private layout memory.

# Implementation playbook

## Milestone 1 — local `DB` binding and isolated persistence root

Configure supported local D1 simulation so preview backend receives `env.DB` and no remote D1 access/resource identity is required.

**Gate:** starter can create/query rows locally and provider-side fixture proves no real D1 was created.

## Milestone 2 — ensure-time migration convergence

During workspace prepare/ensure, initialize local DB and apply committed pending migrations before ready. Make retries safe/idempotent.

**Gate:** migration success/retry tests pass and migration failure blocks ready state.

## Milestone 3 — same-Sandbox persistence proof

Prove HMR/dev-server restart/same physical workspace retain local D1 rows according to supported persistence semantics.

# Failure / recovery cases to implement

```text
local DB init failure
migration failure/retry
persistence root missing/corrupt within same workspace
remote D1 accidentally configured
```

# Tests

```text
env.DB works
local row persists through dev-server restart/HMR
migration replay safe
no real D1 credentials/IDs in Sandbox
provider-side no-real-D1 assertion where configured
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
```

Run configured no-real-D1 provider assertion separately.

# Documentation impact

Update app-standard/local-development/architecture docs for local `DB` semantics only.

# Acceptance criteria

- [ ] preview backend receives canonical `env.DB` through local D1 simulation;
- [ ] ordinary development provisions zero real D1 resources;
- [ ] committed local migrations converge before ready;
- [ ] same physical workspace retains local DB state across normal dev-server lifecycle;
- [ ] generated app code has no dev-only DB branch;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when local D1 preview works reliably; do not implement durable snapshots.

# Non-goals

```text
- No R2 snapshots.
- No checkpoint DB durability.
- No production D1.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
