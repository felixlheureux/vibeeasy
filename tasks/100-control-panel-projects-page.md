# Task 100 — Control Panel Projects Page

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add the minimal Projects list/search/create/open surface to the authenticated Task-99 control panel using Task-61/62 REST semantics.

```text
- frontend projects page + existing platform REST adapters
- <=3 milestones
- one data-loading/create failure model
- no overview/deployment/settings UI
```

## Goal

Let an authenticated user find recent projects, search by name, create a project, and open it from the control panel without duplicating AppsService business logic.

## Why now / dependency

Depends on Tasks 61–62 and Task 99.

## Required context

Read:

```text
tasks/33-control-panel-mvp.md
tasks/61-project-list-search-and-activity.md
tasks/62-convergent-project-create-recovery.md
tasks/99-control-panel-authenticated-shell.md
current frontend conventions/platform REST app endpoints
```

## Locked decisions / invariants

```text
- UI consumes platform REST/application semantics;
- no direct DB/project rules in frontend loaders;
- rows/cards show product concepts only;
- no workspace/provider/repository/internal IDs rendered;
- list/search are bounded;
- create uses natural name intent and server-owned recovery semantics;
- archived state/filter only where supported by Task 61.
```

## Scope

Expected: projects page/components/data client/focused UI tests; small REST adapter fix only if a current public endpoint is missing. Do not add project overview/deployment/settings behavior.

# Implementation playbook

## Milestone 1 — bounded recent list/search

Render recent projects with name/last activity and search using Task-61 REST behavior.

**Gate:** unauthorized/inaccessible data never renders and pagination/bounds remain intact.

## Milestone 2 — create project

Add minimal create interaction using Task-62 convergent create path and clear expected-error handling.

**Gate:** lost-response/retry semantics remain server-owned; UI does not invent idempotency tokens.

## Milestone 3 — open/select project route

Navigate to a stable project route using public `app_id` and no hidden current-project session state.

# Failure / recovery cases to implement

```text
list/search unavailable
empty results
create conflict/archived conflict
expired auth/session handled by Task-99 shell
```

# Tests

```text
list/search/create/open
no provider/internal IDs rendered
no workspace/idempotency fields sent
bounded loading/error states
```

# Verification ladder

```bash
# focused frontend tests
corepack pnpm check
```

# Documentation impact

No durable architecture change expected unless new REST routes are required.

# Acceptance criteria

- [ ] recent list/search works;
- [ ] create uses natural product intent;
- [ ] open route uses stable app_id explicitly;
- [ ] no internal/provider/workspace IDs are rendered or required;
- [ ] business logic remains in AppsService/REST;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when project discovery/create/open works; do not build overview/deployment/settings UI.

# Non-goals

```text
- No project overview.
- No deployments/settings.
- No IDE/chat.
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
