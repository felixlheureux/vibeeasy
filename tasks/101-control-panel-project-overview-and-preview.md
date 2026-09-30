# Task 101 — Control Panel Project Overview and Live Preview

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add one project overview page that summarizes authoritative development/production state and opens the canonical live preview safely.

```text
- frontend project overview + existing REST/preview APIs
- <=3 milestones
- one state-rendering/preview-bootstrap failure model
- no deployment history/settings mutations
```

## Goal

Let an authenticated user understand one project's current development/production state and open the same canonical preview origin used by agents, without inventing UI-only state or retaining signed preview bootstrap credentials.

## Why now / dependency

Depends on Tasks 70, 96, 99, and 100. The real-LLM development-loop gate also requires Task 157 so users have a complete beginner onboarding/help path before product testing.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/33-control-panel-mvp.md
tasks/70-preview-http-hmr-cloud-acceptance.md
tasks/96-production-deployment-public-surface.md
tasks/99-control-panel-authenticated-shell.md
tasks/100-control-panel-projects-page.md
current platform project/workspace/deployment REST schemas
current preview URL/bootstrap endpoint and Task-68 token semantics
current control-panel typed request/query conventions
```

## Current implementation / starting map

Reuse the authenticated client/cache conventions from Tasks 99–100. Do not build a dashboard-specific workspace/deployment state endpoint if the canonical public REST resources already provide the needed state.

Preview bootstrap URLs are security-sensitive short-lived navigation capabilities. Treat them as ephemeral navigation data, not normal durable application state.

## Locked decisions / invariants

```text
- overview renders only public product concepts;
- development state comes from canonical app/workspace REST state;
- production state comes from Task-96 deployment/public production state;
- UI does not infer provider/runtime truth from Cloudflare/GitHub status;
- failed-deployment copy says prior production remains live only when the public resource/current pointer proves that fact;
- live preview uses the exact Task-68/70 canonical per-app preview origin/bootstrap mechanism;
- no separate dashboard-only preview environment;
- persistent Getting started / How to use VibeEasy navigation from Task 157 remains available from the project experience without displacing the Project overview;
- no embedded iframe is required for beta; new-tab preview is the default to keep generated app origin isolated;
- signed preview bootstrap URL/token is short-lived, fetched on demand, never stored in localStorage/cache persistence/analytics/telemetry, and not rendered as reusable text;
- preview window is opened with opener isolation (`noopener` or equivalent) so generated app cannot control the control-panel window;
- UI cannot manufacture preview token/app identity;
- stale workspace/deployment queries cannot overwrite newer authoritative state silently.
```

## Scope

### Expected to change

```text
project overview route/components
project/workspace/production query composition
preview-open action
focused state/preview security tests
```

### May change if required

```text
small missing provider-neutral REST mapper only if canonical service behavior already exists
```

### Do not change in this task

```text
preview token cryptography/bootstrap architecture
workspace/deployment business logic
deployment history/actions
rename/archive settings
embedded IDE/browser tooling
```

# Engineering proof obligations

Prove:

```text
- route project_id is authorized server-side before any state/preview capability is returned;
- overview never displays provider/runtime/internal identifiers;
- concurrent state requests are keyed/cancelled so old response cannot replace newer app/session state;
- preview URL is requested only on explicit user action (or immediately before open), not pre-fetched into long-lived cache;
- preview signed token/capability is absent from persistent browser storage and application telemetry;
- generated app opens on its canonical distinct origin with opener isolation;
- preview open failure leaves control-panel session/state intact;
- not deployed/failed/reconciling/current production copy is derived from canonical public fields, not local heuristics.
```

## Prohibited shortcuts for this task

```text
- iframe preview by default inside control-panel origin;
- storing preview URL/token in localStorage or persisted query cache;
- proxying generated app HTML into control-panel origin;
- treating latest deployment as current production without active/current field;
- reading provider status directly from browser;
- rendering raw internal enums/error payloads;
- inventing a second preview endpoint or token format for humans.
```

# Implementation playbook

## Milestone 1 — authoritative product-state overview

### Deliverable

Render compact Development and Production sections from existing public resources.

### Implementation direction

Map canonical public states to human copy in one small presentation mapping. Unknown future enum/state values must fail safely to a neutral "needs attention"/unavailable presentation rather than exposing raw enum or pretending success.

### Validate before continuing

Fixtures cover ready/cold/needs-attention, not-deployed/current/succeeded/failed/reconciling states and prior-production preservation semantics.

## Milestone 2 — ephemeral canonical preview open

### Deliverable

A user action obtains a fresh canonical preview bootstrap URL and opens it on the app preview origin.

### Implementation direction

```text
click Open Preview
→ authenticated platform request for fresh preview capability
→ validate canonical URL/origin shape
→ open new tab/window with opener isolation
→ do not persist tokenized URL
```

Do not decode/modify the signed token client-side.

### Validate before continuing

Test wrong/malformed preview response, popup/open failure, expired capability, and no token persistence.

## Milestone 3 — bounded failure/refresh behavior

### Deliverable

Unavailable workspace/preview/production states expose small safe recovery actions using canonical error/next_action semantics where relevant.

### Validate before continuing

Session expiry remains owned by Task-99 shell; overview does not enter retry storms or retain prior user's state.

# Failure / recovery cases to implement

```text
workspace unavailable/needs attention
preview unavailable/expired capability
malformed preview response
not deployed
latest deployment failed while previous remains active
reconciling production state
expired auth/session
```

# Tests

Required focused coverage:

```text
safe state rendering
request race/current app identity
canonical preview origin/bootstrap URL
no preview-token persistence/logging
noopener/opener isolation
no provider/internal IDs
truthful failed/reconciling/current-production messaging
```

# Verification ladder

```bash
# control-panel typecheck/unit/component/browser tests
corepack pnpm check
# configured deployed preview-open smoke
```

# Documentation impact

Update control-panel developer docs only for the canonical preview-open security convention if needed. Product preview architecture remains owned by Tasks 68–70.

# Acceptance criteria

- [ ] overview shows authoritative development/production state only;
- [ ] live preview uses canonical short-lived bootstrap and per-app origin;
- [ ] preview capability is not persisted/leaked and opened with control-panel isolation;
- [ ] no provider/runtime IDs or raw internal state are exposed;
- [ ] failure/reconciling/current-production messaging is truthful;
- [ ] request/session races cannot render stale cross-project/user state;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when one project can be understood and its canonical preview opened safely. Do not add deployment history/actions or lifecycle settings.

# Non-goals

```text
- No embedded IDE.
- No default embedded iframe preview.
- No deployment history/action UI.
- No lifecycle settings.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- state authority:
- preview capability handling:
- browser-origin isolation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
