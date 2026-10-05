# Task 90 — Production D1 Binding Integration

**Priority:** P0
**Parent:** [31 — Production D1 Provisioning and Migration Safety](31-production-d1-and-migrations.md)
**Depends on:** [89 — Exact-Checkpoint Production D1 Migrations](89-exact-source-d1-migrations.md)
**Successor:** [94 — Workers for Platforms Candidate Publisher](94-workers-for-platforms-staging-publisher.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: expose one migration-ready internal production DB capability and encode it as WfP `DB` binding
[x] no Workflow/activation redesign
[x] <=2 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
Task-88 Project production DB resource
+ Task-89 migration readiness for deployment checkpoint/manifest
→ provider-neutral ProductionDatabaseBinding capability
→ Cloudflare WfP publisher adapter
→ { type: d1, name: DB, database_id: exact UUID }
~~~

## B. Known-good repository pattern

Provider-specific types remain in provider adapters; application services consume narrow capabilities. Use the current WfP upload/binding API and explicit binding replacement/verification.

## C. State, race, and retry model

Binding issuance is read/validation only. Candidate upload retries must always target the same intended D1 UUID; stale prior candidate bindings cannot be inherited accidentally.

## D. Trust and data-boundary model

D1 UUID/account/provider binding payload are internal. Customer source/wrangler config cannot select or override production resource identity.

## E. External guarantees vs observations

Current WfP API documents D1 binding as `type: d1`, `name`, `database_id`; deprecated `id` must not be used unless the exact pinned endpoint requires it. Re-check before coding.

## F. Configuration and constant ownership

Canonical generated-app production binding name is code-owned constant `DB`, not environment/user config.

## G. Applicable contract/developer rules

~~~text
application domain → provider-neutral capability
WfP adapter → concrete Cloudflare binding payload
migration readiness → exact deployment checkpoint/manifest
public contracts → no provider UUID
~~~

## Goal

Make every WfP production candidate consume the exact Project production D1 only after that database is migration-ready for the deployment's source checkpoint.

## Why now / dependency

Tasks 88–89 establish the persistent DB and exact schema. Task 94 needs a safe binding capability without learning production-D1 business state.

## Required context

~~~text
AGENTS.md
docs/app-standard.md
docs/code-architecture.md
tasks/31-production-d1-and-migrations.md
tasks/88-production-d1-resource-provisioning.md
tasks/89-exact-source-d1-migrations.md
tasks/94-workers-for-platforms-staging-publisher.md
current WfP adapter/provider types
~~~

## Current implementation / starting map

`ProductionDatabaseBindingResolver` now validates exact PostgreSQL migration provenance and issues an immutable internal capability. `cloudflareProductionUploadMetadata` and `verifyCloudflareProductionDatabaseBinding` own WfP mapping/replacement and settings verification. Product publishing/activation remain Tasks 94–95.

## Locked decisions / invariants

~~~text
- binding name exactly DB
- one Project production database persists across releases
- capability requires exact Project ownership and migration readiness for deployment manifest
- Cloudflare database_id never leaves provider/application internal boundary
- customer source/config cannot override DB
- WfP upload explicitly sets/validates intended DB binding every time
- no keep_bindings/default behavior may silently preserve a stale DB
~~~

## Implementation decisions still open

~~~text
- exact internal capability type/owner
- exact migration-ready provenance key checked before issuance
- exact WfP metadata builder reused by Task 94
~~~

## Scope

### Expected to change

~~~text
internal production DB capability/type
migration-readiness resolver
WfP binding metadata adapter/helper
architecture/integration tests
real disposable bind+query fixture
~~~

### Do not change in this task

~~~text
Workflow orchestration
build artifact creation
candidate activation
public provider fields
~~~

## External research questions

1. Confirm current WfP D1 binding field names.
2. Confirm update/keep_bindings behavior and how explicit replacement is guaranteed.
3. Confirm immediate bind/query behavior or any propagation requirement.

# Engineering proof obligations

~~~text
missing/unowned D1 → no capability
migration readiness for wrong checkpoint/manifest → no capability
correct readiness → exactly one DB capability
adapter → exact type/name/database_id
customer config duplicate/conflicting DB → reject
candidate update → cannot silently retain old DB
real user Worker → query migrated schema through env.DB
public schemas → no provider ID
~~~

# Implementation playbook

## Milestone 1 — provider-neutral migration-ready capability

Add the narrow internal resolver/capability and architecture tests.

## Milestone 2 — WfP mapping + real query proof

Map capability to current binding payload and prove a disposable user Worker reads the expected migrated D1.

# Cross-cutting implementation rules

~~~text
- no raw Cloudflare binding object in DeploymentService
- no customer-controlled DB target
- no stale keep_bindings behavior
- no provider ID in public result
~~~

# Failure / recovery cases to implement

~~~text
missing resource
stale migration readiness
duplicate DB binding
invalid/inaccessible database_id
candidate uploaded but env.DB query fails
~~~

# Tests

Focused capability/architecture tests plus a real WfP+D1 bind/query fixture.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update app-standard/architecture for final production `DB` binding semantics and dev/prod storage separation.

# Acceptance criteria

- [x] provider-neutral migration-ready DB capability exists;
- [x] WfP adapter maps it to current exact DB binding;
- [x] stale/wrong binding cannot be preserved;
- [x] provider identity remains internal;
- [x] real bind/query fixture passes;
- [x] full gate passes.

# Stop condition

Stop when deployment publisher can safely consume production DB capability.

# Non-goals

~~~text
- No Workflow
- No activation
- No dev→prod data copy
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- capability boundary:
- WfP mapping:
- real env.DB proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Completion evidence — 2026-10-05

Implemented:
- Read-only binding resolver joins the same authorized Project's deployment, ready checkpoint, exact source backup, persistent production resource and completed migration run in one PostgreSQL snapshot. It checks source SHA, checkpoint identity, backup digest, configured resource scope, exact resource identity, caller-expected manifest digest and complete ordered ledger observations.
- The provider-neutral capability has immutable internal Project/deployment/checkpoint and resource references. A private runtime brand prevents caller-created or copied objects from bypassing issuance. Public contracts/tools/results are unchanged.
- The WfP adapter alone emits exactly one `{ type: "d1", name: "DB", database_id: <exact UUID> }` and explicit `keep_bindings: []`. Strict artifact metadata rejects customer Wrangler/bindings, duplicate/conflicting DB, inherited bindings and retention overrides. Post-upload settings verification rejects missing, duplicate, wrong-type, deprecated-field-only and wrong-identity DB settings.
- The architecture gate now excludes production binding capabilities from development domains. Shared migration fixtures retain explicit database injection, canonical unique Project resource names and owned setup/teardown.

Research:
- Reviewed current [WfP upload API](https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/subresources/namespaces/subresources/scripts/methods/update/), [bindings guide](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/), [namespace API](https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/subresources/namespaces/methods/create/), workers.dev routing/subdomain API and Cloudflare changelogs against pinned Wrangler 4.147.0/source and the existing official cf 1.0.0-beta.12 runner.
- The endpoint documents `database_id` and deprecated `id`; the generic multipart example still shows `id`. Real WfP upload/settings/query proved `database_id` without that alias. `keep_bindings` retains binding types from prior uploads; this adapter explicitly retains none.
- Account → Workers Scripts → Edit authorizes WfP operations; there is no separate WfP API-token permission. The account needs the Workers for Platforms subscription. Initial permission/entitlement preflights returned HTTP 403 before mutation; operator configuration and later successful endpoint preflight are recorded without a propagation-time guarantee.

Engineering evidence:
- 13 new real-PostgreSQL integration cases prove exact readiness, missing/foreign resource/deployment, wrong manifest/checkpoint readiness/source SHA/backup/resource/account, blocked or incomplete ledger, uncompleted existing deployment, empty-manifest readiness, immutable issued capability, strict metadata and settings mismatch rejection. Existing 14 migration cases are preserved. Architecture regressions cover both new capability modules.
- Real disposable proof uses official migrations plus PostgreSQL provenance, uploads a stale-bound User Worker and replaces it with the exact intended DB. It verifies provider settings, queries migrated production rows through a real dispatcher, admits a distinct second deployment/candidate with the same persistent resource and verifies both candidates retain that row. No development rows are imported.
- Final `corepack pnpm test:provider:d1`: 3/3 passed (two files). Both databases, the dispatcher and namespace/candidates were deleted by exact private receipts; provider absence was verified. No existing production namespace/application or control-plane deployment was changed.
- `corepack pnpm check`: 26/26 tasks, 1,300 deterministic tests, zero cache hits (70.221 seconds). Final tooling typecheck covers the subsequent provider-fixture-only changes. Focused architecture/lane checks: 41/41 passed. Documentation and diff checks are recorded below.

Failure evidence and limits:
- First local invocation lacked sandbox Docker access; the authorized Docker invocation exposed shared fixture account/name collisions. Canonical per-Project names corrected isolation without changing database constraints or test scheduling. Another deterministic invocation caught RequestInit exact-optional typing; the next caught the explicit database-injection lane convention. These were corrected without weakening gates.
- Immediate workers.dev GET assertions intermittently received Cloudflare HTML `Page not found` 404s. Safe marker diagnostics showed failed responses did not reach the dispatcher. A dispatcher-only probe and then HEAD readiness were insufficient to establish GET readiness. The final fixture observes SQL-free marked GET readiness on the exact candidate URL/method before its single unmarked database query; it never retries mutations or SQL. Focused real proofs and the final aggregate passed with the existing 10-second request/readiness and 60-second test bounds. No clock expired or was increased.
- Earlier failed invocations and private bounded HTTP evidence remain preserved; successful final runs do not establish a universal Cloudflare ingress root cause or a reliability/propagation guarantee. Cleanup succeeded in those real failure cases. This foundation does not implement product candidate publication, health or activation.

Docs impact: updated architecture, application standard, code architecture, testing and local-development docs. No public contract, new environment knob, source/runtime or AX behavior changed.

Follow-ups intentionally not done: Workflow/release admission, exact-source builder, product publisher/health/activation (Tasks 250/91–98), persistent resource purge, and any dev→prod data-copy feature.

Final closeout checks: `corepack pnpm docs:check`, focused Biome check and `git diff --check` passed after the completion-record updates; final `corepack pnpm typecheck:tooling` passed after provider-fixture changes.
