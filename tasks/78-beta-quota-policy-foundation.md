# Task 78 — Beta Quota Policy Foundation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: centralize closed-beta safety limits in one typed validated product policy without implementing unrelated domain enforcement.

```text
- typed policy/config projection + validation/tests
- <=2 milestones
- no provider/domain enforcement changes
- one startup/config failure model
```

## Goal

Create one authoritative typed beta-safety policy for project count, browser sessions, deployment queue/concurrency, workspace command/output bounds, browser/code result bounds, provider-operation deadlines, and development DB snapshot bounds.

## Why now / dependency

This is the first executable child of Task 30. Tasks 79–83 and Task-36 children consume these values instead of scattering constants or copying provider limits.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/TEMPLATE.md engineering-quality gate
docs/architecture.md
docs/local-development.md
docs/external-dependency-research.md
config/** typed environment/config projection from Task 43
apps/platform/src/env.ts
existing protocol/runtime bound constants
```

## Current implementation / starting map

Reuse Task-43 centralized configuration generation/validation. Do not introduce a second env parser, feature-flag system, billing entitlement layer, or generic quota framework.

## Current upstream research — revalidate before implementation

Provider/account limits are **external ceilings and rate limits**, not VibeEasy product defaults. Current examples include:

```text
Browser Run Paid default: 200 concurrent browsers/account, 3 new browser instances/sec;
Browser Run Free: 3 concurrent, 1 new instance/20 sec;
Browser inactivity timeout defaults to 60s; the current Browser binding API documents `keepAlive` up to 20 minutes while the general limits page still describes ten minutes;
Workers Paid HTTP CPU defaults and account limits are much larger/different than the small closed-beta product policy VibeEasy should enforce.
```

Authoritative sources to re-check only for domains whose chosen defaults depend materially on current provider constraints:

```text
https://developers.cloudflare.com/browser-run/limits/
https://developers.cloudflare.com/workers/platform/limits/
current D1/R2/Workflows limits before snapshot/deployment values are finalized
```

Do not mechanically set VibeEasy limits equal to provider maximums.

## Locked decisions / invariants

```text
- one typed product-level source of truth for tunable beta safety limits;
- central policy describes product intent, not provider plan names/tiers;
- provider hard limits remain separately researched operational constraints;
- conservative defaults target the actual ~20–30 tester closed beta and should stay materially below provider account ceilings where shared resources could contend;
- immutable correctness/security bounds remain code constants when runtime operators should not be able to tune them accidentally;
- only genuinely environment-dependent operational thresholds become deploy-time variables;
- units are encoded in names/types (`*_ms`, `*_bytes`, counts) and parsed once;
- invalid/missing explicitly required config fails during config generation/startup, not first user request;
- cross-field invariants are validated (default <= max, soft <= hard, per-app <= global/account safety cap where both exist);
- numeric parsing rejects NaN, infinity, fractional counts, overflow, negative/zero values when not meaningful;
- normal Worker code consumes the typed policy object, not scattered raw env strings;
- domain-specific atomic enforcement remains in the owning service/tasks;
- limits are safety guardrails, not billing/pricing/plan entitlements.
```

## Implementation decisions still open

```text
- exact policy/module file location within the existing Task-43 config ownership;
- exact conservative defaults after inspecting current app/provider behavior;
- which few thresholds require deploy-time overrides versus fixed product constants;
- whether durations/sizes are represented as branded helper types or plain validated numbers (do not over-abstract).
```

## Scope

### Expected to change

```text
existing platform/config typed policy projection
config schema/generator/tests
wrangler/generated types only if actual deploy-time vars are introduced
docs/local-development.md for operator-tunable values
```

### Do not change in this task

```text
project/browser/deployment quota enforcement
workspace runtime timeout/output behavior
Task-36 snapshot implementation
billing/plans/feature flags
provider-account limit discovery service
```

## External research questions

For each proposed deploy-time default whose safety depends on provider constraints, record:

```text
product limit name
current provider ceiling/rate constraint
why VibeEasy default is lower/equal
whether provider limit varies by plan/environment
```

Do not add an environment variable merely because a provider has a configurable limit.

## Engineering proof obligations

Prove:

```text
- all child-task limits have one typed accessor and documented unit;
- invalid raw configuration fails before request handling;
- default/max and related cross-field relationships are enforced;
- a missing optional override gets the conservative product default, while a missing required environment-specific value fails closed;
- no application service reads a new quota raw from process.env/Worker Env directly;
- provider limits are not copied into names such as `CLOUDFLARE_BROWSER_MAX_*` when the value is a VibeEasy product policy;
- policy serialization/logging contains no secrets and is safe to expose as startup diagnostics only if intentionally useful.
```

# Implementation playbook

## Milestone 1 — typed beta-safety policy

### Deliverable

One typed validated policy exposes the exact limits consumed by the known child tasks.

### Implementation direction

Start from child-task requirements, not a speculative universal quota structure. Use explicit fields grouped by product domain if that improves clarity. Prefer integer milliseconds/bytes/counts with validation over human-duration string parsers unless the existing config system already has a safe canonical parser.

### Validate before continuing

Focused config tests cover defaults, overrides, bad numbers, unit/cross-field mistakes, and generated environment projection.

**Gate:** no child migration while configuration can silently coerce invalid values.

## Milestone 2 — mechanical existing-reader consolidation only

### Deliverable

Existing constants that exactly represent the new policy and can move without behavior change consume the central policy.

### Implementation direction

Do not sneak quota enforcement into this task. If moving a reader changes behavior/lifecycle or crosses a new domain boundary, leave it for its owning child task.

### Validate before continuing

Focused tests prove migrated readers receive the same behavior under defaults and explicit overrides.

# Prohibited shortcuts specific to this task

```text
- one generic `Record<string, number>` quota bag;
- raw string env lookups scattered in application services;
- product defaults copied directly from Cloudflare account maximums;
- making every fixed correctness bound operator-configurable;
- accepting `parseInt("10junk")`, NaN, infinity, or fractional count values;
- units known only by comments rather than field names/types;
- introducing billing/plan/feature-flag concepts because "quota" sounds like entitlements.
```

# Failure / recovery cases to implement

```text
invalid negative/zero limits
integer overflow/fractional count
inconsistent default/max/soft-hard relationships
malformed duration/size configuration
missing required environment-specific override
provider account limit lower than assumed default discovered during research (adjust product default/document consequence)
```

# Tests

Focused config validation/default/projection tests; no provider network access.

# Verification ladder

```bash
# focused config tests
corepack pnpm config:scan
corepack pnpm check
```

# Documentation impact

Document only operator-tunable beta-limit variables, units/defaults, and the fact that product limits are safety policy rather than provider ceilings/billing.

# Acceptance criteria

- [ ] one typed product-level beta-limit policy exists;
- [ ] units/default/max/cross-field relationships are explicit and validated;
- [ ] invalid configuration fails before user requests;
- [ ] conservative defaults are intentionally below/reconciled with current provider limits;
- [ ] no generic entitlements/billing/provider-plan framework is introduced;
- [ ] enforcement remains owned by follow-up domain tasks;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when child tasks can consume one validated safety policy without raw env/constants duplication.

# Non-goals

```text
- No quota enforcement in this task.
- No pricing/plans.
- No usage dashboard.
- No dynamic provider-limit discovery.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- typed policy owner/access path:
- cross-field/unit validation:
- provider ceilings considered versus product defaults:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
