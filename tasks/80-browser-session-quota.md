# Task 80 — Browser Session Quota

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce the Task-78 active browser-session limit without leaking provider sessions or killing arbitrary healthy sessions.

```text
- browser session application service + project/user quota ownership
- <=2 milestones
- one concurrent-acquire/provider-expiry failure model
```

## Goal

Bound Browser Run session creation under concurrent `browser.open` calls while reusing the Task-71 healthy logical project session and reconciling provider-expired sessions before consuming capacity.

## Why now / dependency

Depends on Tasks 71 and 78. Scheduled after the browser lifecycle, inspection,
interaction, and screenshot tasks (71–74) so its quota claims can be integrated
with the implemented browser session application service.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/71-browser-session-and-open-close.md
tasks/78-beta-quota-policy-foundation.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/external-dependency-research.md
current browser session service/coordinator/provider adapter
```

## Current upstream research — revalidate before implementation

Current Browser Run account behavior:

```text
- Workers Paid default: 200 concurrent Browser Sessions/account and 3 new instances/sec;
- Workers Free: 3 concurrent/account and 1 new instance/20s;
- browser sessions default to 60s inactivity timeout; the current Browser binding API documents `keepAlive` up to 20 minutes (the general limits page still describes a ten-minute limit);
- explicit close releases usage immediately;
- provider can return 429 for concurrency/rate/browser-time limits;
- provider session history/close reasons can help reconciliation but should not become the sole product quota store.
```

References:

```text
https://developers.cloudflare.com/browser-run/limits/
https://developers.cloudflare.com/browser-run/features/reuse-sessions/
current Browser Run binding session methods/history types
```

## Locked decisions / invariants

```text
- VibeEasy product limit is intentionally below/equal to provider ceilings and comes from Task 78;
- one healthy reusable Task-71 session is checked before any new quota claim/provider acquire;
- provider-expired/dead sessions do not permanently consume VibeEasy capacity;
- quota is enforced at the browser application-service/session-ownership boundary, not MCP adapter;
- concurrency guard is distributed/project-scoped or durable enough for multiple Worker invocations; no process-global counter;
- a successful local quota claim followed by definite provider rejection is released; an unknown acquire outcome retains capacity;
- provider acquire success followed by local publication failure must close/reconcile the extra provider session rather than leak capacity;
- limit denial is canonical/expected and causes zero new provider acquisition;
- do not kill a random healthy session to make room;
- provider 429 is normalized separately from VibeEasy quota denial because account-level rate/concurrency can still be hit below policy due to other workloads;
- Task 105 later owns stale-session cleanup backstop; this task still cleans its own failed acquisitions.
```

## Implemented quota scope and ownership

```text
- one logical session per Project, enforced by Task 71 and ProjectCoordinator;
- `maxActiveSessionsPerUser` across Projects, enforced by one user-scoped SQLite BrowserQuotaLedger Durable Object;
- Cloudflare account ceilings and rate limits remain separate provider constraints;
- provider liveness is checked at capacity; unknown liveness retains the claim;
- provider 429 maps to `provider.rate_limited`, separate from product quota denial.
```

## Scope

### Expected to change

```text
browser session service/control state
small PostgreSQL/DO quota guard only if required by the chosen user-wide scope
canonical quota/provider-rate error mapping
focused concurrency/provider-failure tests
```

### Do not change in this task

```text
browser inspect/interact/screenshot semantics
maintenance scheduler
provider account-limit configuration
billing
```

## Engineering proof obligations

Prove:

```text
- healthy same-project reuse performs no quota reservation and no provider acquire;
- concurrent opens across projects cannot exceed the configured user/workspace cap;
- concurrent same-project opens still converge through Task-71 to one provider session;
- dead/expired session ownership is reconciled before denying capacity when safe to detect;
- VibeEasy cap denial makes zero provider acquire calls;
- definite provider rejection after reservation releases the slot; unknown outcomes fail closed;
- provider acquire success + local publication failure closes/reconciles the orphan;
- provider 429 does not mutate VibeEasy count incorrectly and preserves Retry-After/backoff classification where available;
- close/replacement releases exactly the matching session generation's quota ownership.
```

# Implementation playbook

## Milestone 1 — atomic product quota claim integrated with Task-71 lifecycle

### Deliverable

Browser session creation path can reserve/release one slot atomically at the chosen ownership scope and reuse healthy sessions without a new claim.

### Implementation direction

If quota is only one-session-per-project, Task-71 project-scoped coordinator may already provide most serialization. If there is a user/workspace-wide cap across many project coordinators, use a real cross-project atomic guard (PostgreSQL row/advisory lock/counter or a dedicated narrow DO) rather than summing local in-memory state. Keep it small and product-specific.

### Validate before continuing

Barrier-synchronized concurrency tests across multiple projects/worker invocations cannot exceed the cap; a naive count/check would fail the fixture.

## Milestone 2 — provider acquisition/reconciliation/error proof

### Deliverable

Quota claim and provider acquisition form a compensatable sequence with no leaked slots/sessions on partial failure.

### Validate before continuing

Failure-injection tests cover provider 429, provider creation failure, acquire-success/publication-failure, expired-session reuse, and repeated close.

# Prohibited shortcuts specific to this task

```text
- process-global `activeBrowserCount`;
- query provider `history()` and use it as VibeEasy ownership truth for every request;
- create provider session first, then check product quota;
- count stale local session records without liveness reconciliation;
- random/LRU eviction of a healthy session to satisfy new open;
- treat Cloudflare 429 as the same error as VibeEasy product quota;
- hold a DB transaction open during Browser Run acquire/close network calls.
```

# Failure / recovery cases to implement

```text
concurrent same-project open
concurrent cross-project opens at cap
provider session expired while locally owned
quota reservation succeeds, provider acquire is definitively rejected or has unknown outcome
provider acquire succeeds, local publication fails
provider 429 with Retry-After
close races replacement generation
```

# Tests

```text
under cap succeeds
healthy reuse consumes no duplicate slot
barrier-synchronized concurrent opens respect cap
rejected open performs no provider acquire
expired session frees/reconciles capacity
definite rejected acquisition releases reservation; unknown outcome retains it
orphan provider acquisition is closed/reconciled
provider-rate and product-quota errors differ canonically
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# explicit real Browser Run boundary smoke when configured
```

# Acceptance criteria

- [x] active browser sessions are bounded by a real cross-request concurrency invariant;
- [x] healthy same-project reuse does not consume duplicate capacity;
- [x] expired/failed/orphan provider sessions reconcile capacity correctly;
- [x] product-quota denial performs no provider acquire;
- [x] provider 429 remains separately actionable/backoff-aware;
- [x] no arbitrary healthy-session eviction is introduced;
- [x] `corepack pnpm check` is green.

# Stop condition

Stop when Browser Run session cost is bounded; do not add cleanup scheduling or other quotas.

# Non-goals

```text
- No browser cleanup scheduler.
- No deployment/project quotas.
- No provider-plan management.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- quota scope/atomic guard:
- provider acquire compensation:
- expired-session reconciliation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
