# Task 119 — Root TypeScript Tooling Normalization

**Priority:** P0 — execute after Task 118

## Task-size gate

One dominant outcome: normalize root first-party executable tooling to TypeScript and a coherent layout without changing tool behavior.

## Goal

Convert root first-party executable repository tooling from mixed `.mjs`/`.ts` sources to TypeScript and organize related scripts coherently while preserving commands, behavior, config ownership, and least-privilege environment handling.

## Why now / dependency

Task 118 provides the final `@vibeeasy/config` package boundary, so root tooling can be normalized once against stable imports rather than churned twice.

## Required context

Read:

```text
- tasks/116-repository-contracts-config-tooling-normalization.md
- tasks/43-centralized-secrets-and-configuration.md
- docs/task-authoring.md
- docs/testing.md
- docs/local-development.md
```

## Current implementation / starting map

Inspect first:

```text
scripts/check-architecture.mjs
scripts/check-docs.mjs
scripts/check-sandbox-version.mjs
scripts/cloud-preflight.mjs
scripts/cloud-test.mjs
scripts/deploy-platform.mjs
scripts/infra.mjs
scripts/sync-starter.ts
scripts/admission.ts
scripts/diagnose.ts
scripts/diagnose/**
scripts/admission/**
package.json
```

Current problem:

```text
- first-party executable tooling uses mixed .mjs and .ts without a semantic distinction;
- package.json alternates between `node` and `tsx` invocation styles;
- related operational tooling is flat/mixed enough that ownership is becoming harder to scan;
- later tasks risk copying whichever style they happen to find first.
```

## Locked decisions / invariants

```text
- first-party executable root tooling uses TypeScript source by default;
- run TypeScript tooling through the existing `tsx` dependency;
- behavior, CLI arguments, exit codes, and generated outputs remain equivalent;
- external/native config formats remain unchanged;
- least-privilege child environment projection from Task 43 must not regress;
- do not hide raw process.env behind a generic helper; preserve explicit composition boundaries;
- do not move domain/service logic into scripts;
- related tooling may be grouped into small directories where that improves ownership;
- no generic CLI framework is introduced solely for this cleanup.
```

## Scope

Includes root executable tooling under `scripts/` and root `package.json` command wiring.

### Expected to change

```text
scripts/check-architecture.mjs
scripts/check-docs.mjs
scripts/check-sandbox-version.mjs
scripts/cloud-preflight.mjs
scripts/cloud-test.mjs
scripts/deploy-platform.mjs
scripts/infra.mjs
package.json
```

### May change if required

```text
scripts/** existing TypeScript entrypoints for consistent grouping/imports
tests that assert script paths/commands
docs that explicitly prescribe obsolete script paths/extensions
```

### Do not change in this task

```text
- apps/*/scripts/wrangler-config.*
- config semantics
- deployment/provider architecture
- CLI behavior beyond path/implementation-language normalization
```

## Engineering proof obligations

```text
Behavior preservation
- existing command names continue to invoke equivalent behavior.

Environment safety
- child processes receive no broader env than before.

Failure preservation
- validation errors remain explicit/non-zero rather than being swallowed during conversion.

Architecture checks
- architecture/docs/sandbox checks continue to inspect the same invariants after path changes.
```

## Implementation playbook

### Milestone 1 — Convert root check/tool wrappers

Convert the simple `.mjs` entrypoints to `.ts`, updating imports and package scripts to `tsx` while preserving arguments/output/exit behavior.

A reasonable target layout is:

```text
scripts/
  architecture/check.ts
  docs/check.ts
  sandbox/check-version.ts
  cloud/preflight.ts
  cloud/test.ts
  deploy/platform.ts
  infra/index.ts
  admission.ts
  diagnose.ts
  sync-starter.ts
```

Exact small grouping may differ if current imports/tests make another arrangement clearer.

Validate focused commands after each moved group.

### Milestone 2 — Update command wiring and tests

Update root package scripts and any tests/docs that intentionally reference executable paths. Remove obsolete `.mjs` files after callers migrate.

Validate:

```bash
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm sandbox:check
corepack pnpm cloud:preflight --help || true
```

Do not fake cloud success; only deterministic/local command wiring is required here.

### Milestone 3 — Repository proof

```bash
corepack pnpm typecheck
corepack pnpm test
corepack pnpm check
```

Also inventory remaining root first-party executable source:

```bash
find scripts -type f \( -name '*.js' -o -name '*.mjs' \) -print
```

Any remaining file must have an explicit external/tooling reason documented in the completion report.

## Failure / recovery cases to implement

```text
- TypeScript conversion changes import.meta/__dirname semantics -> preserve resolved paths exactly;
- child process invocation loses env allowlisting -> fix projection, never spread full process.env as a shortcut;
- moved script path breaks package/test invocation -> update canonical caller rather than retain duplicate wrapper;
- unavailable cloud/provider credentials -> report unavailable; do not weaken local validation or claim pass.
```

## Tests

Use existing script/config/architecture tests. Add only narrow regression coverage for path resolution or CLI argument forwarding if conversion exposes a gap.

## Documentation impact

Update active docs only when they instruct users/agents to run a concrete script file/path that changed. Package command names should remain stable where practical.

## Acceptance criteria

- [x] root first-party executable tooling under `scripts/` is TypeScript unless explicitly exempted;
- [x] root package commands consistently use `tsx` for first-party TypeScript scripts;
- [x] existing CLI behavior/arguments/outputs are preserved;
- [x] Task-43 env projection/secret boundaries do not regress;
- [x] obsolete duplicate `.mjs` entrypoints are removed;
- [x] focused checks and `corepack pnpm check` are green;
- [x] no generic CLI framework or unrelated refactor was introduced.

# Stop condition

Stop when root tooling is normalized and green. Do not convert app-local Wrangler generators in this task.

# Non-goals

```text
- No app-local tooling conversion.
- No config/provider redesign.
- No command UX redesign.
- No dependency upgrade solely for this migration.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
