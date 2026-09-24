# Task 103 — Control Panel Lifecycle and Recovery UX

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add the minimal rename/archive/reopen and human-readable recovery actions needed to complete the closed-beta control panel.

```text
- frontend lifecycle/settings + canonical error/recovery mapping
- <=3 milestones
- one human recovery/lifecycle failure model
- no new backend business semantics
```

## Goal

Let humans perform already-supported safe project lifecycle actions and recover from common workspace/deployment problems without exposing raw errors/provider internals.

## Why now / dependency

Depends on Tasks 63, 99–102. It closes the Task-33 parent plan.

## Required context

Read:

```text
tasks/33-control-panel-mvp.md
tasks/63-project-rename-and-archive-lifecycle.md
tasks/99-control-panel-authenticated-shell.md
tasks/101-control-panel-project-overview-and-preview.md
tasks/102-control-panel-deployments.md
canonical public error contract / next_action semantics
```

## Locked decisions / invariants

```text
- UI calls existing platform application semantics; no business-rule duplication;
- supported lifecycle actions are only those already implemented by product services;
- canonical safe errors/next_action drive human recovery copy/actions;
- raw stack traces/provider payloads/internal enums are not displayed;
- no team/org administration;
- no provider management controls;
- no browser IDE/chat.
```

## Scope

Expected: lifecycle/settings UI, safe error/recovery mapping, focused UI tests, one deployed beta-like smoke. Do not add new backend lifecycle semantics beyond tiny adapter gaps.

# Implementation playbook

## Milestone 1 — rename/archive/reopen UI

Expose only lifecycle actions implemented by Task 63 and preserve stable app identity/routes.

**Gate:** provider resources are never directly managed from UI.

## Milestone 2 — canonical recovery UX

Map safe product states/errors to concise human language and smallest useful action, e.g. retry development, inspect/retry deployment, return to projects, reauthenticate.

**Gate:** no raw error/provider payload is rendered.

## Milestone 3 — deployed control-panel smoke

Prove browser sign-in → projects → open overview → preview → deployment state → one lifecycle action in a beta-like environment.

# Failure / recovery cases to implement

```text
rename conflict
archived project
workspace unavailable/needs attention
preview unavailable
failed/reconciling deployment
expired auth/session
```

# Tests

```text
lifecycle actions
safe recovery copy/actions
no raw provider/internal data
stable app routing after rename
bounded deployed smoke
```

# Verification ladder

```bash
# focused frontend tests
corepack pnpm check
# configured deployed control-panel smoke
```

# Documentation impact

Update local-development/control-panel routing docs only if needed.

# Acceptance criteria

- [ ] supported lifecycle actions work through existing services;
- [ ] common recovery states map to safe human-readable actions;
- [ ] raw provider/internal/stack data is never rendered;
- [ ] no new provider/admin/IDE/chat product is introduced;
- [ ] deployed smoke passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when the minimum closed-beta human oversight surface is complete.

# Non-goals

```text
- No browser IDE/terminal/Monaco.
- No AI chat.
- No team/org administration.
- No provider-management console.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
