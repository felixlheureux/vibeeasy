# Task 298 — Dashboard-Session-Only Atomic Project Creation API

**Status:** Queued — execute after Task 297.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** Task 297 creation catalog/policy.
**Successor:** [299 — Dashboard New Project Flow](299-dashboard-new-project-flow.md)

## Goal
Move Project creation onto one control-panel session-only server path while reusing `ProjectsService.create` and making initial capability selection atomic with Project admission.

## Authoritative path
```text
dashboard browser session
→ control-panel BFF
→ control-panel-only Platform endpoint
→ ProjectsService.create
→ PostgreSQL Project/template/capability transaction
```

The general `/v1/projects` machine API must no longer be the creation authority after Task 301, but this task establishes the new human-session path first so there is no broken intermediate dashboard state.

## Input contract
Create a dedicated control-panel creation schema containing only:
```text
name
template
database_enabled
```

`template` is required in this dashboard flow because the human explicitly selected it.
`database_enabled` is the initial capability selection. It is validated against Task 297 server-owned policy in the same ProjectsService transaction.
Do not include the optional idea/handoff text. That remains browser-local and is never sent to Platform.
Do not expose user-supplied idempotency controls in UI.

## Session-only boundary
Add a control-panel Platform endpoint under the existing `/v1/control-panel` family, not the general machine API.

Requirements:
```text
session cookie required
Authorization/Bearer must not be accepted as creation authority
same existing account/session verification path
no browser-supplied caller-type header/flag
no OAuth scope as substitute for dashboard session
```

If both cookie and Authorization are present, creation authority must come from the intended dashboard session contract only.

## BFF boundary
Add an explicit same-origin dashboard creation mutation using existing BFF conventions.

BFF must:
```text
require dashboard origin / same-origin fetch metadata
parse canonical shared input
forward only host cookie + bounded JSON
never forward Authorization
never expose Platform/provider headers
```

## Atomic service semantics
`ProjectsService.create` owns one transaction for:
```text
workspace ownership resolution
template create-enabled validation
active immutable version selection
database required/default validation
Project insert/natural intent recovery
copied database_enabled state
quota check
```

Do NOT implement create Project then database.enable as a second mutation.
App + database=false must fail before Project creation.
Basic/Website/Game may be created with database=false or true according to Task 297.

## No runtime/provider effects
Creation must not wake Sandbox, hydrate source, install packages, create D1, checkpoint, deploy or publish.

## Retry / lost response
Preserve current creation convergence semantics. A lost dashboard response after commit must be recoverable by Project list/search/name identity rather than creating a second Project.

## Testing
Prove cookie session creates Project; bearer-only control-panel creation is rejected; cross-origin POST rejected; invalid combinations rejected before insert; App DB-off rejected; Basic DB-off/on accepted; response loss does not duplicate; no runtime/provider calls.

## Acceptance criteria
- [ ] dedicated control-panel session-only creation endpoint exists;
- [ ] BFF exposes one same-origin creation mutation;
- [ ] ProjectsService remains sole business owner;
- [ ] starter + initial DB capability are atomic;
- [ ] bearer/OAuth cannot use creation endpoint;
- [ ] no compute/provider side effect occurs;
- [ ] lost-response behavior remains convergent;
- [ ] full deterministic gate passes.

## Stop condition
Stop when the dashboard has a secure backend creation path. Do not build the UI or remove old MCP/general REST creation yet.

## Non-goals
```text
No wizard UI
No MCP removal
No Guide changes
No source hydration
No post-create capability mutation
```

## Completion report
```text
Control-panel endpoint:
BFF endpoint:
Session-only enforcement:
Atomic capability selection:
Lost-response behavior:
No-runtime/provider proof:
Tests:
Full gate:
Deviations:
```