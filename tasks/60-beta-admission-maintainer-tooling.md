# Task 60 — Beta Admission Maintainer Tooling

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: provide a small auditable repository command for issuing/revoking/inspecting beta admission state.

```text
- one CLI/script boundary + Task-55 service
- <=2 milestones
- no admin UI
- no OAuth/client-registration work
```

## Goal

Let maintainers manage closed-beta admission safely from repository tooling without exposing stored secrets or bypassing Task-55 business rules.

## Why now / dependency

Depends on Task 55. This completes the operational admission path without expanding Auth/OAuth scope.

## Required context

Read:

```text
tasks/55-beta-admission-and-personal-workspace-persistence.md
docs/local-development.md
current repository CLI/script conventions
```

## Current implementation / starting map

Inspect existing scripts/package commands and the Task-55 admission service. Reuse application logic rather than issuing ad-hoc SQL from shell scripts.

## Locked decisions / invariants

```text
- command is auditable and repository-owned;
- uses Task-55 admission logic;
- production is never the implicit/default target;
- stored token hashes/private credentials are never printed;
- raw one-time token may be printed only at creation if token-based admission is used;
- no admin dashboard.
```

## Implementation decisions still open

```text
- exact command name;
- exact inspect output fields;
- whether email-based and token-based admission are both needed by current schema.
```

## Scope

### Expected to change

```text
scripts/** or current CLI package
root/package scripts
focused command tests
docs/local-development.md
```

### Do not change in this task

```text
Auth Worker hooks
OAuth/CIMD/DCR
project lifecycle
browser UI/admin panel
```

# Implementation playbook

## Milestone 1 — issue/revoke command

Add explicit environment targeting and safe output. Route mutations through Task-55 application/service logic.

**Gate:** local/dev DB tests prove issue/revoke behavior and no secret hashes are printed.

## Milestone 2 — bounded inspect/help + docs

Expose only useful admission status and document safe usage, environment selection, and production caution.

# Failure / recovery cases to implement

```text
unknown target
already admitted
already revoked/used
invalid environment/config
```

# Tests

Use a test/local database by default. Ensure production connection is never selected implicitly.

# Verification ladder

```bash
# focused CLI tests
corepack pnpm check
```

# Documentation impact

Update local-development/operator instructions for the command.

# Acceptance criteria

- [ ] maintainers can issue and revoke admission state;
- [ ] inspect output is bounded and secret-safe;
- [ ] production is explicit, never default;
- [ ] command reuses Task-55 logic rather than duplicating SQL;
- [ ] no admin UI is added;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when closed-beta admission can be safely operated from repository tooling.

# Non-goals

```text
- No admin dashboard.
- No OAuth client-management CLI.
- No project-management CLI.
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
