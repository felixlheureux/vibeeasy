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

Let maintainers manage closed-beta admission safely from repository tooling without exposing stored secrets, connecting to the wrong environment by accident, or bypassing Task-55 business rules.

## Why now / dependency

Depends on Task 55. This completes the operational admission path without expanding Auth/OAuth scope.

## Required context

Read:

```text
tasks/55-beta-admission-and-personal-workspace-persistence.md
tasks/TEMPLATE.md engineering-quality gate
docs/local-development.md
docs/code-architecture.md
config/** current typed environment/config loader
scripts/** current repository command conventions
```

## Current implementation / starting map

Inspect existing scripts/package commands, `config/doctor.ts`/environment selection patterns, database connection composition, and the Task-55 admission service.

Known-good patterns to reuse:

```text
- typed centralized environment/config projection;
- direct invocation of owning application/domain logic instead of copied SQL;
- structured deterministic CLI exit codes;
- secret redaction rules already used by config/diagnostic tooling.
```

Do not write a shell script that opens PostgreSQL and mutates admission tables directly.

## Locked decisions / invariants

```text
- command is auditable and repository-owned;
- mutations use Task-55 admission logic/invariants;
- environment target is mandatory and explicit;
- production is never inferred from defaults, current shell directory, or an ambient URL alone;
- production mutation requires an explicit production-capability flag/confirmation mechanism owned by the CLI, not a default prompt that automation can accidentally accept;
- stored token hashes/private credentials/database URLs are never printed;
- raw one-time admission token may be printed exactly once at creation if token-based admission is used;
- stdout/stderr are bounded and machine-readable enough to audit;
- no admin dashboard.
```

## Implementation decisions still open

```text
- exact command name/subcommands;
- exact inspect output fields;
- whether email-based and token-based admission are both needed by current schema; only token based
- whether JSON output is useful in addition to concise human output.
```

## Scope

### Expected to change

```text
scripts/** or current CLI package
root/package scripts
focused command tests
docs/local-development.md or operator doc owned by docs/README.md
```

### Do not change in this task

```text
Auth Worker hooks
OAuth/CIMD/DCR
project lifecycle
browser UI/admin panel
Task-55 DB semantics
```

## Engineering proof obligations

Prove:

```text
- no command invocation can silently select production;
- malformed/missing environment selection fails before DB connection/mutation;
- production mutation needs an explicit, testable opt-in capability;
- issue/revoke/inspect call the Task-55 service or one shared domain seam, not copied table SQL;
- repeated issue/revoke behavior follows the durable service semantics;
- stdout/stderr never contain verifier hashes, DB credentials, Better Auth secrets, or unrelated user records;
- nonzero exit codes distinguish invalid usage/config from domain rejection/internal failure without dumping raw provider/DB exceptions.
```

# Implementation playbook

## Milestone 1 — explicit-target issue/revoke command

### Deliverable

Maintainers can issue/revoke admission through Task-55 logic with explicit target selection and safe output.

### Implementation direction

```text
parse CLI args with a tiny existing/local parser pattern
→ resolve explicit environment through central config
→ fail closed before connection if target is invalid/ambiguous
→ construct owning DB/service dependency
→ invoke domain operation
→ render bounded redacted result
```

Do not add a full CLI framework unless the repository already uses one or parsing complexity genuinely requires it.

### Validate before continuing

Use local/Testcontainers-backed command tests. Capture stdout/stderr and assert secrets/verifiers/DB URLs are absent. Prove production cannot be selected by omission.

**Gate:** fix target-selection/redaction failures before inspect/help work.

## Milestone 2 — bounded inspect/help + operator docs

### Deliverable

Inspect reports only the minimum useful admission status and help text explains environment/production safety.

### Implementation direction

Do not expose token verifier/hash, internal auth rows, complete user profile, or raw timestamps/IDs that have no operator value. Prefer stable status/expiry/revocation/consumption fields.

# Failure / recovery cases to implement

```text
missing/unknown target
explicit production target without production opt-in
already admitted
already revoked/used/expired
invalid environment/config/database connectivity
safe domain error versus unexpected failure rendering
```

# Tests

Use a test/local database by default. Tests must never contact production/provider SaaS.

Required focused coverage:

```text
issue + inspect + revoke happy path
repeated/convergent command behavior
missing target fails before DB work
production requires explicit capability
stdout/stderr redaction
nonzero exit code on invalid/domain failure
```

# Verification ladder

```bash
# focused CLI tests
corepack pnpm config:scan
corepack pnpm check
```

# Documentation impact

Update the repository's owning local-development/operator documentation with exact safe examples. Examples must use non-production environment names by default.

# Acceptance criteria

- [ ] maintainers can issue, inspect, and revoke admission state through Task-55 logic;
- [ ] environment selection is explicit and fail-closed;
- [ ] production cannot be selected or mutated accidentally;
- [ ] inspect/output is bounded and secret-safe;
- [ ] no ad-hoc admission SQL or second business path exists;
- [ ] command has deterministic exit behavior and focused tests;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when closed-beta admission can be safely operated from repository tooling. Do not add broader admin/project operations while here.

# Non-goals

```text
- No admin dashboard.
- No OAuth client-management CLI.
- No project-management CLI.
- No generic CLI framework migration.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- Task-55 service path reused:
- environment/production safety model:
- output redaction evidence:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
