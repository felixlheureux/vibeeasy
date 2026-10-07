# Task 282 — Optional Production D1 Phases and Publication Binding

**Status:** Complete — 2026-10-07.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Depends on:** Tasks 280–281.
**Successor:** [283 — Public Database Enablement through REST and MCP](283-project-database-enable-api.md)

## Task-size gate — coordinated migration exception
This is one serving-path migration: exact checkpoint DB applicability must drive migration input, database/migrate phases, and publication binding consistently. Splitting those pieces would permit DB-less releases to provision D1 or DB-backed releases to publish without it.

## Goal
Allow source-only checkpoints to release successfully with no production D1 and no DB binding, while preserving the current lazy persistent D1 path for DB-backed checkpoints.

## Authoritative applicability
Production DB applicability comes from the exact ready deployment checkpoint:
```text
checkpoint.snapshot_id = null     → DB-less release
checkpoint.snapshot_id != null    → DB-backed release
```
Do not use current Project.database_enabled alone and do not inspect mutable workspace source during deployment.

## Keep the six-step contract
Retain:
```text
build
database
migrate
publish
health
activate
```

DB-less:
```text
build      succeeded
database   skipped
migrate    skipped
publish    normal, no DB binding
health     normal
activate   normal
```

DB-backed retains current behavior.

The step ledger, retry, restart, observation and control-panel semantics must treat `skipped` as a satisfied predecessor. Do not remove step rows or invent another workflow.

## Skip admission
Database and migrate phases must decide not-applicable before any provider/database effect. A skipped step records terminal truth, no retryable error, and no fake provider attempt.

Inspect current `DeploymentService.runPhase` and implement at the lowest practical layer; do not teach every Workflow caller separate branching.

## Build migration input
Current build tooling requires `migrations/` before executing customer build code. Change that contract narrowly:
```text
DB-less checkpoint
→ migrations/ may be absent
→ canonical empty/no-DB migration descriptor

DB-backed checkpoint
→ existing exact bounded migration directory/manifest required
```

Do not make migration directory arbitrary/configurable. Do not let DB-backed releases bypass migration validation.

## Publisher contract
Make the internal publication database capability optional.

DB-backed:
```text
resolve exact migration-ready ProductionDatabaseBinding
→ include DB binding
```

DB-less:
```text
do not resolve ProductionDatabaseBinding
→ upload no DB binding
```

Provider inspection must verify absence of DB for DB-less candidates. Do not use keep_bindings or equivalent behavior that could retain a stale binding.

If a Project already owns production D1 but later releases DB-less source:
```text
retain D1 + ownership row
publish candidate without DB
```
A later DB-backed release reuses the same persistent D1.

## Credential/composition behavior
A never-DB release must not require `PRODUCTION_D1_API_TOKEN`. Construct/use the D1 provider only for DB-applicable releases.

Do not weaken WfP publication credentials.

## Provider research — mandatory
Re-check pinned Cloudflare/cf/Wrangler behavior and current official docs:
- https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/

Record:
```text
assets-only User Worker metadata
D1 binding metadata
how absence is inspected
binding replacement semantics
pinned provider/API consequence
```

## Verification
Deterministic:
```text
DB-less build with no migrations/ succeeds
DB-backed missing migration structure fails
DB/migrate phases skip durably
skipped prerequisites permit later phases/retry logic
DB-less publication input omits DB
inspection rejects unexpected DB
DB-backed regression remains green
```

Real provider fixture:
```text
DB-less disposable candidate → no D1 binding → serves
DB-backed disposable candidate → exact D1 binding
existing Project D1 + DB-less candidate → D1 retained, candidate no DB
later DB-backed candidate → same D1 reused
```
Use exact receipt-owned cleanup.

## Acceptance criteria
- [x] DB-less release keeps six steps with database/migrate skipped;
- [x] skipped is a satisfied predecessor for ordering/retry;
- [x] never-DB Project provisions no production D1;
- [x] DB-less build needs no fake migrations directory;
- [x] DB-backed migration rules remain strict;
- [x] DB-less candidate has no DB binding and cannot inherit one;
- [x] DB-less release needs no D1 provider credential;
- [x] existing D1 is retained during later DB-less release;
- [x] later DB-backed release reuses persistent D1;
- [x] deterministic and provider gates pass.

## Stop condition
Stop when one existing deployment workflow supports both exact checkpoint types. Do not add public enablement/UI or starter source.

## Non-goals
```text
No DB delete
No provider choice
No second workflow
No starter implementation
No public enable tool/UI
```

## Completion report — 2026-10-07

- **Applicability:** The exact ready checkpoint's nullable snapshot drives build, phase admission and publication. Current Project permission and mutable source are not consulted.
- **Skipped phases:** `DeploymentService.runPhase` persists database/migrate as skipped under the existing Project/deployment lock before provider admission. Attempts remain zero; there is no provider call or retryable error. Skipped phases satisfy ordering, retry selection and actual Workflow restart, including a later unknown publication outcome. Cancellation/supersession still stops work.
- **Build:** The exact checkpoint flag reaches the isolated build runner and durable receipt. Source-only builds produce the canonical empty migration manifest and accept absent `migrations/`; DB-backed builds retain bounded validation before customer code. Receipt reconciliation rejects applicability drift.
- **Publisher:** The internal database capability is optional. Source-only candidates omit it and persist nullable candidate database ownership through additive migration `0015_numerous_owl.sql`. Upload metadata explicitly replaces bindings with `keep_bindings: []`; settings inspection rejects every unexpected DB-named or D1 binding. WfP credentials remain required.
- **Credentials:** Lazy phase composition was exercised with no production D1 credentials; skipped phases never construct/use the D1 provider. Source-only publication never resolves a production database binding.
- **Never-DB proof:** A disposable real WfP candidate published and served with ASSETS only, no DB binding, no production database row and null candidate database ownership.
- **Retained D1/reuse proof:** The same real fixture activated a source-only successor of a DB-backed Project, retained the existing D1 UUID/ownership row and published a later DB-backed candidate with that exact UUID. Settings and direct candidate/health/dispatch responses were verified.
- **Regression:** Existing DB-backed build, database/migration, binding, health, activation, retry and unknown-outcome coverage remains green.
- **Validation:** `corepack pnpm check` passed all 27 tasks / 1,703 tests. Focused PostgreSQL/service/control/actual Workflow tests passed, including 60 tests after the skipped-replay fix. Native isolated build proof passed 8 tests with 7 owned runtime creations and zero residue. The real WfP provider suite passed 1 test in 51.21s. AX passed all 16 scenarios, including public MCP text showing database/migrate skipped and publish pending. Schema regeneration reported no further changes.
- **Cleanup:** Real-provider cleanup verified receipt-owned candidate tags/ETags, D1 identity, namespace, route/KV and fixture Worker removal. Native cleanup reported zero residue. No shared Platform deployment, hosted database migration, persistent local reset or public enablement/UI work was performed.

### Research and documentation

Pinned Wrangler 4.147.0, `cf` 1.0.0-beta.12, SDK/types and multipart upload implementation were checked against current official [WfP bindings](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/), [static assets](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/static-assets/) and [runtime bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/) documentation. Upload metadata carries explicit bindings; preserving existing bindings requires `keep_bindings`. The implementation supplies an empty preservation list. Provider settings expose D1 `database_id`; observed disposable uploads confirmed assets-only metadata and exact DB UUID inspection. These observed fixture results do not imply globally atomic KV propagation.

Active architecture, code architecture, application standard, configuration, agent interface and testing docs now describe source-only build/skip/binding semantics and retained production D1. The queue and parent plan record this child complete; Task 283 is next.

### First-failure evidence and deviations

The first broad run timed out in the existing local D1 CLI test's 30s `execFileSync` query clock. Its unchanged isolated file passed 3 tests in 12.39s; the final normal full run passed. The precise initial scheduling/runtime cause remains unproven. Logs remain at `/private/tmp/vibeeasy-task282-check.log`, `/private/tmp/vibeeasy-task282-check-final.log` and `/private/tmp/vibeeasy-task282-check-complete.log`; a migration-history assertion was updated from 15 to 16 for the new additive migration.

Provider failures retained bounded private diagnostics and exact owned cleanup. They identified workers.dev ingress readiness and, subsequently, an existing fixture hostname using the `prj_` public ID directly. The fixture now waits for actual read-only candidate/health readiness within its existing request bound and uses canonical `productionApplicationUrl` for Dispatch. The 90s route convergence clock and all product/test timeout values remain unchanged. Final proof is recorded in `/private/tmp/vibeeasy-task282-provider-complete.log`. No blanket retries, worker caps or mocked serving path were introduced.
