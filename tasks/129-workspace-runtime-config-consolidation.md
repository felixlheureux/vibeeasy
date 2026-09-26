# Task 129 — Workspace and Coordinator Runtime Config Consolidation

**Priority:** P0 — execute after Task 128 and before Tasks 119–120 / remaining product work

## Task-size gate

One dominant outcome: make workspace/coordinator/preview runtime timing consume canonical `RuntimeConfig` instead of independent hard-coded operational literals.

## Goal

Remove duplicated workspace, operation-deadline, coordinator lease/heartbeat, and preview-token runtime timing literals by routing them through the typed `RuntimeConfig` model established by Task 118, while preserving security/correctness invariants and current behavior.

## Required context

Read:

```text
- tasks/118-config-package-consolidation.md
- docs/configuration.md
- docs/code-architecture.md
- docs/testing.md
```

Inspect current:

```text
apps/platform/src/sandbox/deadlines.ts
apps/platform/src/sandbox/coordinator-lease.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/browser/coordinator-client.ts
apps/platform/src/ide/preview-token.ts
apps/platform/src/sandbox/workspace.ts
packages/config/**
```

## Current problem

Current code contains operational timing literals independent of central policy/config, including:

```text
Git hydration cap
lease duration
heartbeat extension
waiter duration
retry-after interval
client heartbeat interval
preview token TTL
```

Some overlap existing policy concepts; others have no typed config owner.

## Locked decisions / invariants

```text
- operational timing belongs to RuntimeConfig;
- security/correctness invariants do not become tunable merely to eliminate literals;
- provider/public contract bounds remain separate from runtime config;
- one semantic timing knob has one canonical owner;
- no broad Worker Env is passed into domain/runtime modules for convenience;
- defaults preserve current behavior unless an existing duplicate conflicts with the canonical value established by Task 118;
- environment-variable projection is added only when a real environment-specific operational need exists.
```

## Scope

Classify and migrate meaningful workspace/coordinator/preview operational timing values to `RuntimeConfig`, then inject narrow typed config into the owning components.

## Engineering proof obligations

```text
- operation deadline/headroom and Git/install/dev-server caps have one canonical owner;
- coordinator lease, heartbeat, waiter, and retry timing remain internally consistent;
- heartbeat interval remains safely below lease/extension expiry via validated cross-field invariants;
- preview token TTL remains explicit and tested;
- no security/authorization/source-confinement invariant is made runtime-configurable;
- default behavior remains equivalent.
```

## Implementation playbook

### Milestone 1 — complete RuntimeConfig fields + validation

Add genuinely missing runtime fields to `@vibeeasy/config` with units and cross-field validation. Do not add deployment variables unless justified.

### Milestone 2 — inject + remove duplicate literals

Migrate deadline/workspace/coordinator/preview readers to narrow typed config and remove duplicated semantic constants. Preserve pure local implementation constants when `docs/configuration.md` classifies them that way.

### Milestone 3 — validation

Add focused tests for default values, cross-field rejection, lease/heartbeat relationships, preview TTL, and workspace timeout consumption.

```bash
corepack pnpm check:architecture
corepack pnpm check
```

## Acceptance criteria

- [ ] meaningful workspace/coordinator/preview runtime timing has one canonical RuntimeConfig owner;
- [ ] duplicate semantic timing literals are removed;
- [ ] coordinator timing relationships are validated;
- [ ] preview token TTL is explicit and centrally owned;
- [ ] security/public-contract invariants remain non-configurable unless deliberately owned elsewhere;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when the owned runtime timing values are singular and typed. Do not continue into script/tooling normalization.

# Non-goals

```text
- No workspace cold-start snapshot implementation.
- No coordinator algorithm redesign.
- No preview-token cryptography/version redesign.
- No make-every-constant-configurable exercise.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- config classification/ownership:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
