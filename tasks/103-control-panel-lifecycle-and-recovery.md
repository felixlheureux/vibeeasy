# Task 103 — Control Panel Lifecycle and Recovery UX

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add the minimal rename/archive/reopen UI and safe human recovery actions needed to complete the closed-beta control panel, using existing product semantics only.

```text
- frontend lifecycle/settings + canonical error/next_action mapping
- <=3 milestones
- one human recovery/lifecycle failure model
- no new backend business semantics
```

## Goal

Let humans perform already-supported project lifecycle actions and recover from common auth/workspace/preview/deployment problems without duplicating business rules, exposing raw internals, or turning machine `next_action` values into arbitrary client-side behavior.

## Why now / dependency

Depends on Tasks 63 and 99–102. It closes the Task-33 parent plan.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/33-control-panel-mvp.md
tasks/63-project-rename-and-archive-lifecycle.md
tasks/99-control-panel-authenticated-shell.md
tasks/101-control-panel-project-overview-and-preview.md
tasks/102-control-panel-deployments.md
packages/contracts public error/NextAction schemas
current control-panel request/cache/error conventions
```

## Current implementation / starting map

Reuse the same authenticated REST client, query/cache layer, public schemas, and safe error envelope established by Tasks 99–102.

Do not parse error message strings to decide behavior. Recovery actions are driven by stable public state/error codes/`next_action` through a closed UI mapping.

## Locked decisions / invariants

```text
- UI invokes only lifecycle operations implemented by Task 63/public REST;
- no business-rule duplication in frontend;
- rename/archive/reopen are durable server mutations; optimistic visual state cannot be treated as committed truth;
- stable project_id remains the route identity across rename;
- archive never implies immediate provider deletion;
- reopen exists only if backend/public Task-63 semantics actually implemented it;
- canonical safe errors + bounded `next_action` drive recovery choices;
- `next_action` is data from a trusted VibeEasy public contract, but the frontend maps only known enum values to predeclared UI actions; it never executes URLs/commands/provider instructions from error text;
- raw stack traces/provider payloads/internal enums/source/logs are not rendered;
- retry buttons use canonical retry semantics and never blindly replay inspect-first/unknown-outcome mutations;
- logout/user switch clears lifecycle/recovery state;
- no team/org administration/provider management/browser IDE/chat.
```

## Scope

### Expected to change

```text
control-panel lifecycle/settings components
closed safe error/recovery presentation mapping
focused mutation/recovery UI tests
deployed beta-like control-panel smoke
```

### May change if required

```text
small missing REST adapter only when corresponding Task-63/ApplicationService behavior already exists
```

### Do not change in this task

```text
AppsService lifecycle rules
provider deletion/renaming
maintenance cleanup
raw diagnostics/log API
new auth behavior
```

# Engineering proof obligations

Prove:

```text
- rename sends only stable project_id + intended product name and server owns normalization/conflict rules;
- successful rename changes display/name but not route identity or provider resource identity;
- mutation timeout/unknown outcome leads to authoritative refetch before another mutation attempt;
- archive UI does not claim resources/data were physically deleted;
- reopen UI appears only if supported by current public contract;
- known next_action values map to an explicit allowlisted UI action table;
- unknown/new next_action degrades to neutral guidance rather than executing arbitrary behavior;
- inspect-first recovery first refreshes/observes relevant state before enabling repeated mutation;
- expected validation/conflict/auth/unavailable states are shown without raw server/provider strings;
- destructive/lifecycle actions require clear human intent but do not add fake backend confirmation booleans;
- no user A state/toast/error payload survives logout into user B session.
```

## Prohibited shortcuts for this task

```text
- string matching raw error.message to choose recovery;
- evaluating/dispatching arbitrary next_action text;
- optimistic archive/rename treated as durable without server confirmation/refetch;
- automatic retry of inspect-first/unknown-outcome mutation;
- showing stack/provider response for "advanced details";
- direct GitHub/D1/WfP controls in UI;
- adding reopen semantics only in frontend;
- treating archive as physical delete.
```

# Implementation playbook

## Milestone 1 — lifecycle mutations as server-state projections

### Deliverable

Rename/archive and supported reopen operate through canonical REST/ApplicationService paths with stable routing.

### Implementation direction

After mutation success, invalidate/refetch authoritative project state rather than reconstructing all consequences client-side. A small optimistic text field may be used only if rollback/unknown outcome is handled explicitly; simplest correct beta implementation may wait for server confirmation.

### Validate before continuing

Tests cover rename conflict, same-name convergence, archive repeat, stable app route, and no provider action.

## Milestone 2 — closed canonical recovery-action mapping

### Deliverable

One small typed UI mapping converts public error/state combinations into human text + predeclared safe action.

### Implementation direction

Conceptually:

```text
next_action=authenticate
  → sign-in flow
inspect_source_before_retry
  → not applicable to control-panel lifecycle unless owned UI supports the inspect operation; otherwise explanatory action
retry_with_backoff
  → bounded explicit retry/refetch
inspect_workspace_before_retry
  → refresh workspace/project state first
correct_request
  → focus validation fields
unknown action
  → generic safe "refresh / try again / contact operator" message
```

Do not expose internal diagnostic IDs except an `error_id` copy action if that is intentionally useful to support and safe by contract.

### Validate before continuing

Table-driven tests cover every currently public `NextActionSchema` enum and guarantee newly added enum values force a test/update rather than silently becoming executable behavior.

## Milestone 3 — deployed closed-beta oversight smoke

### Deliverable

Real browser flow:

```text
sign in
→ projects
→ create/open
→ overview + preview open
→ deploy/status
→ rename or archive/reopen supported lifecycle action
→ inject one expected recoverable error/session expiry
→ safe recovery/logout
```

### Validate before continuing

Browser DOM/network assertions prove no provider/internal/stack data appears and no stale previous-user data remains after auth transition.

# Failure / recovery cases to implement

```text
rename validation/slug conflict
archive/reopen repeat
mutation response lost/timeout
workspace unavailable/needs attention
preview unavailable
failed/reconciling deployment
expired/revoked session
unknown future next_action
```

# Tests

Required focused coverage:

```text
lifecycle stable identity
server confirmation/refetch after mutations
canonical next_action allowlist mapping
inspect-first no-blind-retry behavior
unknown-action safe fallback
no raw provider/internal/stack data
logout/user-switch cache isolation
real beta-like browser smoke
```

# Verification ladder

```bash
# control-panel typecheck/unit/component/browser tests
corepack pnpm check
# configured deployed control-panel smoke
```

# Documentation impact

Update control-panel/local-development docs only for user-visible recovery conventions and deployed smoke setup if needed. Do not duplicate protocol error documentation into UI docs.

# Acceptance criteria

- [ ] supported lifecycle actions use existing service semantics and stable app identity;
- [ ] unknown mutation outcomes refetch/inspect server truth before retry;
- [ ] recovery actions are a closed mapping from canonical safe public state/next_action;
- [ ] no raw provider/internal/stack data or arbitrary recovery instructions are rendered/executed;
- [ ] auth/user changes clear user-scoped state;
- [ ] deployed beta-like control-panel smoke passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when the minimum closed-beta human oversight/recovery surface is complete. Do not add provider-management, diagnostics console, IDE, terminal, or AI chat.

# Non-goals

```text
- No browser IDE/terminal/Monaco.
- No AI chat.
- No team/org administration.
- No provider-management console.
- No raw diagnostic log viewer.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- lifecycle server-authority:
- next_action/retry mapping:
- cross-user/error-data isolation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
