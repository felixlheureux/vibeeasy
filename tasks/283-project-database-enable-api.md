# Task 283 — Public Database Enablement through REST and MCP

**Status:** Queued — execute after Task 282.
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
- [ ] one semantic enable operation exists in REST and MCP;
- [ ] ProjectsService owns authorization/state change;
- [ ] operation is idempotent and provider-free;
- [ ] tool metadata truthfully describes consequence/retry;
- [ ] no fake confirmation or provider arguments;
- [ ] ProjectResource inspection reflects enabled state;
- [ ] database-not-enabled recovery points to the tool;
- [ ] tool manifest/AX budgets are updated from measured output;
- [ ] full gate passes.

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
