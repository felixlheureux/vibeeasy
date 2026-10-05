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

No production D1 capability/binding adapter exists. Current WfP publishing tasks are planned only.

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

- [ ] provider-neutral migration-ready DB capability exists;
- [ ] WfP adapter maps it to current exact DB binding;
- [ ] stale/wrong binding cannot be preserved;
- [ ] provider identity remains internal;
- [ ] real bind/query fixture passes;
- [ ] full gate passes.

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
