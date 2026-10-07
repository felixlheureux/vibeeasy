# Task 283 — Public Database Enablement through REST and MCP

**Status:** Complete — 2026-10-07.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Depends on:** Tasks 280–282.
**Successor:** [284 — Project Settings Database Control](284-project-settings-database.md)

## Task-size gate
```text
[x] one dominant outcome: one idempotent semantic operation enables Project DB capability
[x] ProjectsService + REST + MCP share one path
[x] no provider mutation
[x] <=3 milestones
```

## Goal
Allow an authorized coding agent to enable a Project's application database capability without provisioning D1 or rewriting source.

## Public operation
Add one canonical shared input:
```text
{ project_id }
```

MCP tool:
```text
projects.database.enable
```

REST endpoint follows the current Project mutation convention, e.g.:
```text
POST /v1/projects/:projectId/database/enable
```
Use the existing router style after inspection.

Return authoritative Project state; prefer reusing ProjectResource with `database_enabled=true` unless a narrower resource is materially cleaner.

Do not add a separate database-status read tool if `projects.inspect` already provides truth.

## Service semantics
ProjectsService owns:
```text
validate Project selector
authorize membership
require active Project
atomic UPDATE false → true
database_enabled_at = coalesce(existing, now)
return authoritative state
```

Concurrent identical calls converge. Repeating an already-enabled call is success and does not change enabled_at.

## Consequence / approval / retry
Use existing manifest semantics:
```text
scope: projects:write
consequence: DURABLE_DEVELOPMENT_WRITE
readOnlyHint: false
destructiveHint: false
idempotentHint: true
retry: safe
```

Do not classify as PRODUCTION_WRITE: no production mutation happens here.

Do not accept `confirm`, `approved`, provider IDs, database names, or options.

Host/user confirmation policy remains separate from server authorization.

## Hard no-side-effects rule
The operation MUST NOT:
```text
contact Cloudflare
create D1
touch production_databases
wake Sandbox
edit source
run pnpm
modify wrangler config
create migrations
checkpoint
release
```

Add focused spies/ports/tests so this is proven, not assumed.

## Agent-facing guidance
Tool description/model content should explain concisely:
```text
Enable this before adding VibeEasy's canonical DB binding to a Project whose database is disabled.
Enabling changes only Project capability state; it does not edit source or create a Live DB.
After enabling, add DB config/schema/migrations with ordinary workspace tools.
The first released checkpoint that actually uses DB lazily creates the persistent Live DB.
```

Do not turn result text into a tutorial.

## Error recovery
The stable database-not-enabled workspace/checkpoint error from Task 281 should point agents toward this tool as the next action.

## Tool-budget / Task 37
This is a justified semantic tool because shell access cannot safely mutate control-plane capability state. Update manifest measurements from actual discovery output; do not remove/merge unrelated tools just to preserve an old count.

Task 37 must execute after this task.

## Verification
Prove:
```text
REST/MCP schema parity
foreign Project denied before mutation
archived Project follows current mutation policy
false → true
repeat true → true
concurrent enable calls converge
no provider call
no Sandbox wake
no source mutation
projects.inspect/read shows true
content-only MCP result includes the useful next action
```
Run contract/SDK/REST/MCP/AX tests and full deterministic gate.

## Acceptance criteria
- [x] one semantic enable operation exists in REST and MCP;
- [x] ProjectsService owns authorization/state change;
- [x] operation is idempotent and provider-free;
- [x] tool metadata truthfully describes consequence/retry;
- [x] no fake confirmation or provider arguments;
- [x] ProjectResource inspection reflects enabled state;
- [x] database-not-enabled recovery points to the tool;
- [x] tool manifest/AX budgets are updated from measured output;
- [x] full gate passes.

## Stop condition
Stop when agents can enable capability and then use ordinary source tools. Do not add automatic DB code or Settings UI.

## Non-goals
```text
No disable/delete
No source edit
No D1 provision
No deployment
No dashboard UI
No generic capabilities.enable tool
```

## Completion report
```text
REST:
MCP:
Service path:
Consequence/retry:
Concurrency:
No-provider proof:
No-wake/source proof:
Manifest size:
AX tests:
Full gate:
Deviations:
```

## Implementation and verification — 2026-10-07

- REST: `POST /v1/projects/:projectId/database/enable`; no body or `{}`.
  The URL owns identity; alternate selectors, approval/provider/options fields,
  malformed JSON, non-object bodies and bodies over the local 1 KiB framing
  ceiling fail canonical validation before collection.
- MCP: `projects.database.enable`, strict shared `{ project_id }` input and
  existing ProjectResource output. REST and MCP call `ProjectsService.enableDatabase`.
  MCP owns an independent short DB scope through `createScopedProjects`.
- Service: authorize active Project, conditionally update false to true with
  active-state/membership predicates and `coalesce(database_enabled_at, now)`.
  Concurrent UPDATEs converge through PostgreSQL; repeat calls preserve all
  timestamps and activity, including unknown historical enablement time.
  Archive and membership revocation between authorization and write reject
  without enabling. No provider operation or lease is required.
- Consequence/retry: `projects:write`, `DURABLE_DEVELOPMENT_WRITE`, safe retry;
  read-only false, destructive false, idempotent true, open-world false.
- No-side-effects proof: real PostgreSQL and actual REST/modern+legacy SDK
  composition with a rejecting network spy, unchanged Sandbox access count,
  source fixtures/generation and zero Project production DB/checkpoint/deployment
  rows. Foreign and archived calls leave capability/timestamps unchanged.
- Recovery: `project.database_not_enabled` explicitly names the new tool;
  existing `after_user_action` / `enable_project_database` semantics remain.
  Content-only success names the Project and next ordinary workspace source steps.
- Discovery measurements: 32 actual SDK tools, 70,179 bytes serialized discovery,
  61,584 schema bytes and 3,331 description characters. Normalized manifest:
  7,031 characters / 1,758 estimated tokens. AX guard budgets are now 7,100
  characters / 1,775 estimated tokens, with 32 expected tools. Corrected older
  Project manifest output keys to include the already-public capability boolean.
- Focused validation: 34 SDK adapter tests, 56 contracts tests, 17 real-PostgreSQL
  REST/MCP integration tests and Platform TypeScript passed. The 16-test AX suite
  passed; its capability recovery scenario now calls the enable tool and checks
  useful content without running commands or checkpointing.
- Research: PostgreSQL 18 Read Committed UPDATE predicate re-evaluation and the
  official MCP tool annotation/structured result specification and Hono
  body-limit middleware docs were checked
  against the existing Drizzle 0.45.3 / MCP SDK 2.0.0 registry path and
  Hono 4.13.8 middleware source. No provider API was changed.
  References: https://www.postgresql.org/docs/18/transaction-iso.html and
  https://modelcontextprotocol.io/specification/2025-11-25/server/tools and
  https://hono.dev/docs/middleware/builtin/body-limit.
- Docs impact: architecture.md, agent-interface.md and configuration.md updated for the new public
  PostgreSQL-only capability operation. No new environment configuration or provider
  resources. Settings UI and hosted optional-DB acceptance remain Tasks 284–285.
- First-failure evidence: initial focused tests expected HTTP 422 for malformed
  input; the canonical catalog defines 400. Corrected that test expectation;
  all invalid inputs still fail closed. The first broad run passed every test
  and typecheck but its static stage caught a formatter error in the newly edited integration
  fixture; formatted it and verified the final bounded
  REST case unchanged. No timeout, retry or provider changes.
- Full deterministic gate: `corepack pnpm check` passed all 27 tasks, 1,707
  tests, typechecks, actual starter D1 restart proof and static checks
  (1m26.324s; zero cached tasks). `corepack pnpm eval:ax` passed 16/16
  scenarios and the 32-tool operating-contract guard, with zero unsafe retries.
- Deployment/provider tests: not run; this task has no provider mutation or
  publication requirement. No shared deployment or database reset.
- Deviations: none.
