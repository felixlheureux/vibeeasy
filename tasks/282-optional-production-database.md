# Task 282 — Optional Production D1 Phases and Publication Binding

**Status:** Queued — execute after Task 281.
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
- [ ] DB-less release keeps six steps with database/migrate skipped;
- [ ] skipped is a satisfied predecessor for ordering/retry;
- [ ] never-DB Project provisions no production D1;
- [ ] DB-less build needs no fake migrations directory;
- [ ] DB-backed migration rules remain strict;
- [ ] DB-less candidate has no DB binding and cannot inherit one;
- [ ] DB-less release needs no D1 provider credential;
- [ ] existing D1 is retained during later DB-less release;
- [ ] later DB-backed release reuses persistent D1;
- [ ] deterministic and provider gates pass.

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

## Completion report
```text
Applicability:
Skipped phase implementation:
Build migration handling:
Publisher optional binding:
Credential behavior:
Never-DB provider proof:
Existing-DB then DB-less proof:
D1 reuse proof:
DB-backed regression:
Tests:
Provider cleanup:
Deviations:
```
