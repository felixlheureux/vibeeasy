# Task 128 — Browser Config and Policy Consolidation

**Priority:** P0 — execute after Task 118 and before Task 129 / remaining product work

## Task-size gate

One dominant outcome: make browser runtime/observation behavior consume the canonical `QuotaPolicy` / `RuntimeConfig` model instead of duplicating operational values as hard-coded literals.

## Goal

Remove duplicated browser operational/safety literals and route browser session, timeout, observation, and screenshot limits through the canonical typed configuration/policy ownership established by Task 118 without changing public browser contracts or security invariants.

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
apps/platform/src/browser/cloudflare-runtime.ts
apps/platform/src/browser/service.ts
apps/platform/src/browser/observer.ts
apps/platform/src/browser/coordinator-client.ts
packages/contracts/src/browser.ts
packages/config/**
```

## Current problem

Current browser code independently hard-codes values including:

```text
Browser Run keep-alive
page-load timeout
action timeout
screenshot timeout
screenshot output byte cap
observer lifetime
event-ring capacity / observation limits
DOM scanning/output limits
```

Some duplicate existing policy concepts; at least one current screenshot-byte limit differs from the central policy value.

## Locked decisions / invariants

```text
- public request/result bounds remain in @vibeeasy/contracts;
- security invariants such as allowed-host confinement, one-page containment, and recording=false do not become tunable knobs;
- product resource/safety allocations consume QuotaPolicy;
- operational browser timing consumes RuntimeConfig;
- local implementation-only constants may remain local when docs/configuration.md classifies them that way;
- one semantic knob has one owner; do not retain duplicate fallback literals in multiple layers;
- BrowserService/BrowserRuntime receive narrow typed config/policy values, not broad Worker Env.
```

## Scope

Includes classification and migration of current browser runtime literals to their correct canonical owners.

Do not change public schemas merely to make config easier.

## Engineering proof obligations

```text
- default browser behavior remains equivalent except where an existing duplicate literal contradicted canonical policy;
- screenshot/runtime output enforcement uses one canonical safety limit;
- timeouts/keep-alive use typed RuntimeConfig;
- public schema bounds remain deterministic and environment-independent;
- provider hard ceilings are not confused with VibeEasy policy;
- security/origin confinement remains fixed and tested.
```

## Implementation playbook

### Milestone 1 — classify + inject canonical values

Use `docs/configuration.md` to classify each meaningful browser literal. Add any genuinely missing QuotaPolicy/RuntimeConfig fields to `@vibeeasy/config`; do not create environment variables unless there is a real deployment-specific requirement.

Pass narrow browser policy/runtime configuration through composition into BrowserService/CloudflareBrowserRuntime/observer construction as appropriate.

### Milestone 2 — remove duplicated literals + prove behavior

Remove duplicated operational/safety literals owned by config/policy. Keep and name true local/security/contract constants.

Add focused tests for default values, explicit overrides where supported, screenshot byte enforcement, observer/session timing, and unchanged origin/security behavior.

### Milestone 3 — validation

```bash
corepack pnpm check:architecture
corepack pnpm check
```

## Acceptance criteria

- [ ] browser resource/safety limits consume canonical QuotaPolicy where applicable;
- [ ] browser operational timing consumes canonical RuntimeConfig where applicable;
- [ ] no duplicated semantic browser limit remains hard-coded in service/runtime/observer layers;
- [ ] public contract bounds remain in contracts and do not depend on environment config;
- [ ] security invariants were not made tunable;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when browser configuration/policy ownership is singular and explicit. Do not continue into workspace/coordinator cleanup.

# Non-goals

```text
- No browser feature redesign.
- No public schema expansion.
- No generic browser-config framework.
- No provider-limit discovery service.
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
