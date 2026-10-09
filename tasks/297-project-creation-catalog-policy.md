# Task 297 — Project Creation Catalog and Template Capability Policy

**Status:** Complete 2026-10-09 — server-owned catalog/policy and deterministic verification complete. Next executable: Task 298.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Successor:** [298 — Dashboard-Session-Only Atomic Project Creation API](298-dashboard-project-creation-api.md)

## Task-size gate
```text
[x] one dominant outcome: expose one server-owned new-Project catalog/policy
[x] template metadata + shared contract only
[x] no dashboard wizard yet
[x] no endpoint move yet
[x] <=3 milestones
```

## Goal
Create one authoritative bounded catalog describing which templates are selectable for new human-created Projects and the database policy for each. The dashboard must not hard-code template availability or infer it from retained registry artifacts.

## Current authoritative path
```text
project_templates
→ active_version_id
→ project_template_versions
→ ProjectsService.create(template key)
→ immutable registry source
```
Task 351 retires legacy Starter entirely. There is currently no durable distinction between a registered template and one approved for new creation.

## Locked catalog
Selectable after Tasks 287–294:
```text
app
basic
website
game
```
Legacy `starter` must be absent from the executable registry and local/development catalog after Task 351. Eligibility is durable policy, not UI string filtering.

## Durable template policy
Add the smallest schema needed to represent creation eligibility and DB policy without inventing a generic capability engine.

Expected template-level metadata:
```text
project_templates.create_enabled boolean not null
```

Expected immutable-version database policy after optional-DB work:
```text
database_default
database_required
```
or the narrowest equivalent representation Task 280 lands.

Locked values:
```text
App:      required=true,  default=true
Basic:    required=false, default=false
Website:  required=false, default=false
Game:     required=false, default=false
```

Do not implement a generic arbitrary capability list in PostgreSQL. Reassess only when a second real capability is implemented.

## Control-panel creation catalog contract
Add one canonical schema in `@vibeeasy/contracts` for dashboard consumption.

Conceptual shape:
```text
{
  templates: [
    {
      key,
      name,
      description,
      best_for,
      technical_details,
      database: { available, required, default_enabled },
      accounts: { available, required, default_enabled, public_signup_default },
      coming_later: [...]
    }
  ]
}
```

Keep it bounded and static-size. User-facing descriptions may be code-owned typed presentation metadata. Separate durable eligibility/policy from friendly copy. Do not store marketing copy in PostgreSQL.

## Accounts metadata

Catalog policy must represent the already-implemented App Accounts capability:

```text
App:
  accounts.available = true
  accounts.required = true
  accounts.default_enabled = true
  accounts.public_signup_default = "open"

Basic / Website / Game:
  accounts.available = false
  accounts.required = false
  accounts.default_enabled = false
```

Accounts is not configurable in the dashboard for beta; it is included with App and unavailable on the other starters.

Do not add an accounts_enabled creation input field. Project Accounts truth is copied from immutable template capability metadata.

## Coming-later metadata

Approved presentation-only roadmap hint:

```text
Game → Multiplayer — Coming later
```

Do not show App Accounts as Coming later. Basic/Website need no invented roadmap items.

Coming-later entries are disabled/non-interactive presentation metadata only: no request field, no Project state, no persistence, no enable API.

## Endpoint ownership
Expose this catalog only through the authenticated control-panel path, e.g. `GET /v1/control-panel/project-creation`, following current naming conventions.

Do not add an MCP catalog tool. Do not expose template version IDs, source_ref, SHAs or provider identities.

## Selection validation owner
`ProjectsService.create` must validate server-side:
```text
template exists
template create_enabled=true
active immutable version exists
initial database selection obeys required/default policy
App Accounts requirement is copied from template/version policy and cannot be disabled by creation payload
```
Do not trust dashboard state for correctness and do not scatter template conditionals through UI/BFF code.

## Migration
Use ordinary additive migration(s). Do not rewrite baseline/history. Existing Projects remain unchanged.

## Testing
Real PostgreSQL proof:
```text
catalog returns exactly App/Basic/Website/Game
retired starter absent and rejected
App DB required/on
Basic/Website/Game DB optional/off default
coming-later metadata limited to approved entries
no version/provider internals
forged create-disabled template rejected
App + database=false rejected
Basic/Website/Game database=false/true accepted
```

## Acceptance criteria
- [x] retained and create-selectable templates are distinct server-side;
- [x] catalog exposes exactly App/Basic/Website/Game;
- [x] retired starter remains absent and rejected;
- [x] database required/default policy is authoritative server-side;
- [x] friendly descriptions are typed presentation metadata, not DB bloat;
- [x] coming-later entries are unpersistable presentation-only data;
- [x] no MCP catalog/create capability is added;
- [x] forged invalid combinations fail server-side;
- [x] full deterministic coverage passes: fresh test/type/build owners passed; the aggregate stopped only at formatting, corrected and verified by full static checks.

## Stop condition
Stop when one server-owned catalog/policy exists and is proven. Do not build the wizard or move creation endpoints yet.

## Non-goals
```text
No wizard UI
No Project creation BFF mutation
No MCP removal yet
No auth/multiplayer implementation
No generic capability registry
No template marketplace
```

## Completion report
```text
Schema/migration:
Create-enabled policy:
Database policy:
Catalog contract:
Presentation metadata:
Coming-later metadata:
Retired Starter absence proof:
Forgery/server-validation proof:
Tests:
Full gate:
Deviations:
```

## Implementation and validation record

Docs impact: architecture.md + agent-interface.md + configuration.md + testing.md. Reuses ProjectsService,
the ownership-row admission lock, immutable template selection and database scopes.
`database_enabled` is retained as the immutable default; adds `database_required` and
`create_enabled`, with a required-implies-default PostgreSQL CHECK. New templates
fail closed by default. Migration 0025 backfills only new policy under transaction-held
DDL locks and restores the exact immutable-version trigger before commit; existing
Projects/source/default/accounts state is untouched.

Research: lockfile-resolved Drizzle ORM 0.45.3/Kit 0.31.11 (declared Kit ^0.31.4) and PostgreSQL 18 fixture.
[Official Drizzle generation](https://orm.drizzle.team/docs/drizzle-kit-generate)
supports generated additive DDL plus seed SQL; [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html)
documents named trigger enable/disable and DDL locking. Actual migration/constraint
behavior is tested on PostgreSQL, not inferred from mocks. Existing Better Auth
session verifier is reused unchanged; new route rejects Authorization before it.

Focused experiment: real PostgreSQL catalog/admission + historical DB/Accounts upgrades.
First sandbox run could not access Docker (container runtime discovery failed before
any tests); same unchanged command retried with authorized Docker access. Platform and
contracts typechecks and architecture check passed. Wrangler's sandbox log write was
unavailable; typecheck nevertheless completed successfully. No provider mutation or
cloud deployment is required by this task.


First real PostgreSQL run: catalog/admission behavior passed; two assertions failed.
Historical Accounts projection accidentally omitted sourceRef, and a new trigger check
looked at Drizzle's outer query message rather than PostgreSQL cause. Hypotheses confirmed
by focused correction: restore selected historical sourceRef and assert nested cause.
Focused rerun: 4 files, 15/15 tests passed, including existing Project service proof.
Fixtures and Testcontainers teardown completed.

Fresh-gate checkpoint: question is whether the final catalog/schema change preserves
all deterministic repository owners. New evidence is green focused PostgreSQL and types/
architecture. A narrower run cannot prove the task's required full acceptance. Target
local repository only, `corepack pnpm check --force`; standard harness owns temporary
PostgreSQL/workerd/CLI resources and cleanup. No cloud deployment, physical Project
reset or provider resource mutation. Full gate runs once for this credible candidate;
any failure returns to its focused owner.


First fresh full gate stopped at Platform integration: 455/457 cases passed.
Unchanged focused reproduction confirmed both first boundaries: migrations inventory
expected 25 applied files but additive 0025 makes 26; Starter-retirement fixture invoked
current admission against its deliberately pre-0024/pre-0025 schema, so PostgreSQL
reported missing database_required. Correction updates inventory and seeds the historical
surviving App via real PostgreSQL, retaining current service observation/admission after
upgrade. Historical source projection excludes only newly added policy; the new required
policy is asserted separately. Existing Project/source/accounts/database preservation,
active/archived retirement veto, rollback, exact registry and immutable trigger assertions
remain intact. No product patch, coverage reduction or clock change.


Focused clean-candidate regression after historical-fixture corrections: migrations,
retirement and catalog 6/6 passed. The retirement survivor also proves 0025 preserves
existing Project state and immutable source/default/accounts while adding App-required DB.
Second fresh-gate checkpoint: same complete local scope and standard owned cleanup,
new evidence is the passing unchanged product path with corrected historical fixtures.
Private validation log /tmp/vibeeasy-task297-gate.log is temporary and removed after
recording redacted results. No additional product or provider change.


Second fresh gate: all test/type/build owners passed, including Platform PostgreSQL
457/457. Final check:repo failed at exactly one formatter diagnostic in the opt-in
cloud catalog fixture (31/32 tasks, zero cached). Applied formatter only, with no
semantic test or product correction. Focused formatter/static verification precedes
final complete acceptance. Existing undeclared-env warnings remain unchanged.


## Completion evidence

Schema/migration: generated additive 0025, retained database_enabled default plus new
immutable database_required and durable create_enabled (fail-closed false default).
Create-enabled policy: only App/Basic/Website/Game seeded eligible; retained source
is not eligibility. Inactive/disabled/retired new admission fails before insert.
Database policy: App required/on; other three optional/off by default, with explicit
initial true/false accepted atomically. Accounts copies immutable policy without input.
Catalog contract: bounded canonical contracts schema and cookie-only no-store
GET /v1/control-panel/project-creation; no internal versions/source/provider fields.
Presentation metadata: typed code-owned descriptions; Game Multiplayer is the only
coming-later hint, with no request field or durable capability state.
Retired Starter absence proof: real PostgreSQL catalog/registry and retirement proof.
Forgery/server-validation proof: App off, disabled/inactive templates and wrong keyed
retry rejected; concurrent/natural/keyed replay and later enablement preserve state.
Tests: focused catalog/admission/upgrades 15/15; closing affected migration/retirement/
catalog 6/6; fresh complete test/type/build owners passed, Platform integration 457/457.
Full gate: final aggregate reached 31/32 tasks, zero cached, and failed only fixture
formatting. Formatter correction and complete check:static passed. Human questioned
repeating all tests for formatting; no third full run was needed or performed. The
original aggregate is not represented as an exit-zero run; unaffected test evidence
plus corrected static verification establishes completed deterministic coverage.
Docs impact: architecture, agent-interface, configuration and testing updated.
Deviations: reuses existing immutable database_enabled as default; initial DB input
remains internal until Task 298 rather than extending MCP/general REST discovery.
Provider/cloud/AX: no cloud rollout/provider mutation required or performed; unchanged
local runtime/AX suites are included in deterministic coverage.
Debug residues: temporary guidance/static/full-gate logs removed; no diagnostic code,
clock changes, test bypasses, scratch tests or owned cloud resources retained.
Next: Task 298; no wizard, BFF creation mutation or MCP removal implemented here.
