# Task 31 — Production D1 Provisioning and Migration Safety — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The production database lifecycle is independent from development D1 snapshots. It is composed into automatic production releases by Task 32.

## Goal

Give each Project exactly one persistent production D1 database, provisioned lazily by the first production release, migrated from the exact durable checkpoint source, and attached to every production Worker through the canonical `DB` binding.

## Current architecture

~~~text
development
→ Sandbox-local D1-compatible persistence
→ checkpoint logical SQL snapshot in R2

production
→ one real Cloudflare D1 per Project
→ independent rows/data
→ schema advances through production migrations from exact release checkpoint source
→ every WfP candidate receives binding DB
~~~

Development snapshot bytes are never copied into production implicitly.

## Current Cloudflare facts — re-check in children

Reviewed 2026-10-05:

~~~text
D1 create request currently accepts name/jurisdiction/location/read-replication fields
→ provider UUID is returned by Cloudflare
→ current documented create request does NOT accept a caller-selected UUID

D1 list accepts a name filter
→ deterministic Project-owned name can be used to reconcile an ambiguous create
→ multiple/mismatched exact-name results are conflicts, never arbitrary adoption

official D1 migrations
→ ordered SQL files
→ applied names tracked in d1_migrations by default

current Cloudflare cf CLI
→ cf d1 migrations apply <DATABASE_ID> --dir <trusted-dir>
→ remote by default
→ avoids customer-controlled Wrangler binding/config for selecting production DB

Workers for Platforms D1 binding
→ type=d1
→ name=DB
→ database_id=<Cloudflare UUID>
~~~

Official references:

~~~text
https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/
https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/list/
https://developers.cloudflare.com/d1/reference/migrations/
https://developers.cloudflare.com/cf/wrangler/migrate/
https://developers.cloudflare.com/api/resources/workers_for_platforms/
~~~

## Locked product invariants

~~~text
- Project creation, preview, automatic safety checkpoint and explicit checkpoint create zero production D1 resources by themselves;
- first actual production Workflow lazily ensures the Project production D1;
- one durable Project resource claim owns one deterministic production D1 name and later one exact provider UUID;
- provider create happens outside PostgreSQL transactions;
- ambiguous create reconciles through the deterministic claimed name in the designated account before any retry;
- zero exact-name results permits retry; one compatible exact result may converge; multiple/conflicting results are ownership conflicts;
- once provider UUID is recorded, all later operations use exact UUID;
- production D1 persists across deployments;
- production source rollback never implies DB rollback;
- production migrations come from the deployment's exact ready checkpoint/source backup, never live Sandbox source;
- development DB snapshot data never enters production unless a future explicit data-copy feature is designed;
- production migration runner is platform-controlled and never exposes D1 Write credentials to generated/customer code;
- production migration policy for beta is forward-compatible/expand-first: a failed or superseded release must not rely on destructive schema rollback;
- arbitrary destructive migrations that can break the currently active Worker are unsupported for beta unless a later task designs a safe data/schema cutover mechanism;
- production binding is exactly DB;
- Cloudflare provider IDs/payload types remain internal;
- persistent D1 purge belongs to explicit tombstone/purge workflow, never archive or failed deployment cleanup.
~~~

## Executable children

1. [88 — Production D1 resource provisioning](88-production-d1-resource-provisioning.md)
2. [89 — Exact-checkpoint production D1 migrations](89-exact-source-d1-migrations.md)
3. [90 — Production D1 binding integration](90-production-d1-binding-integration.md)

Required order:

~~~text
88 → 89 → 90 → close 31
~~~

## Parent acceptance

- [x] one Project converges to one exact production D1;
- [x] create-response loss cannot create duplicate Project databases;
- [x] production migrations are derived from exact checkpoint source backup;
- [x] migration runner uses platform-controlled Cloudflare tooling/credentials;
- [x] official migration ledger + VibeEasy checksum/provenance prevent unsafe replay/drift;
- [x] beta migration compatibility policy protects the still-active Worker before cutover;
- [x] WfP candidate receives exactly the expected `DB` binding;
- [x] production data persists across later deployments;
- [x] development rows are never implicitly imported.

## Non-goals

~~~text
no dev→prod data copy
no automatic destructive schema rollback
no per-deployment production database
no customer Cloudflare credentials
no database resource creation from preview/checkpoint paths
~~~

## Parent closeout — 2026-10-05

Tasks 88–90 complete the independently tested production-D1 foundation: persistent resource claims, exact-checkpoint migration provenance and internal binding issuance/WfP mapping. Task 90's real disposable proof verified stale-binding replacement, migrated `env.DB` reads and retained production rows across distinct deployment candidates, with receipt-owned cleanup; its earlier ingress failure evidence remains recorded. Automatic product release integration, candidate publication and activation remain Task 32's children. This closeout does not claim that those queued paths are deployed.
