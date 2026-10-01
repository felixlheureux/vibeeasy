# Task 101 — Control Panel Project Overview and Live Preview

**Priority:** P0

**Status:** completed — implementation, repository gate and deployed preview acceptance passed.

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

Depends on Tasks 70, 99, and 100 for development. The queue intentionally runs this task before production; Task 96 is unfinished, so the overview must show production status as unavailable until its canonical active/current public resource exists. Do not implement speculative production DTOs or infer not-deployed state. The real-LLM development-loop gate also requires Task 157 so users have a complete beginner onboarding/help path before product testing.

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
- production state comes from Task-96 deployment/public production state when implemented; until then show unavailable and make no deployment/current/prior-production claims;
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

Fixtures cover ready/cold/stopped, unavailable and unknown states. Task 96 owns the later production contract; production presentations/fixtures must follow that resource when it exists.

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

- [x] overview shows authoritative development/production state only;
- [x] live preview uses canonical short-lived bootstrap and per-app origin;
- [x] preview capability is not persisted/leaked and opened with control-panel isolation;
- [x] no provider/runtime IDs or raw internal state are exposed;
- [x] production unavailable messaging is truthful; current/failed/reconciling production presentations await Task 96;
- [x] request/session races cannot render stale cross-project/user state;
- [x] `corepack pnpm check` is green.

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

## Implementation and verification evidence — 2026-10-01

Implemented: selected-Project Development/Production overview, observation-only workspace reads, scoped manual/focus/reconnect refresh, and explicit canonical preview opening through existing `workspace.ensure`. Production shows unavailable until Task 96 implements the current/active public resource; no deployment truth is inferred.

Engineering evidence:
- State authority: existing Project/workspace REST → ProjectsService/IdeService. BFF only adds explicit GET workspace and same-origin POST ensure mappings; authorization and coordination remain Platform-owned.
- Preview capability handling: ensure runs only after a click and successful blank-tab creation. The capability remains in transient action variables, outside Query/mutation caches, storage, rendered links and reporting. Duplicate clicks are guarded; a lost response disables another open until a successful workspace read. Cancellation does not imply startup rollback.
- Browser-origin isolation: opener is detached and verified before the request; the response must be ready and match HTTPS, the exact canonical Project host derived through `buildPreviewHost`, and the bootstrap path, with no userinfo/port/query/fragment. Pending tabs close on failure or route/account teardown.
- Configuration: preview base/prefix come from the same canonical environment selection as the assistant connection URL, projected through the existing Vite/public-env seam. Existing query policy remains authoritative. Generated preset primitives are unchanged.

Research:
- Pinned Query 5.104.0, Router 1.170.41, React 19.3.0 and Cloudflare Vite plugin configuration inspected. [TanStack cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation) confirms signal consumption; scoped workspace reads propagate it through the existing transport.
- [HTML window-opening specification](https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-open) and [MDN Window.open](https://developer.mozilla.org/en-US/docs/Web/API/Window/open) checked: open synchronously during user activation; `noopener` returns null even on success, so use a blank handle with verified detached opener before navigation to detect blocked tabs.
- [Cloudflare service-binding HTTP](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) checked; preserve existing service binding, streamed no-store responses and minimal credential forwarding.

Tests: all 48 control-panel tests, control-panel/cloud typechecks, architecture/docs/convention checks and the full `corepack pnpm check` passed. The first full-gate attempt hit sandbox restrictions; the next attempt collided with the local browser stack on the live-D1 port; the final full gate passed with those ports free. Existing lint warnings remain warnings.

Failure/recovery evidence: rendered HTTP fixtures prove cold/ready/stopped/unavailable/unknown states, wrong/malformed/cross-Project capabilities, blocked tabs with no ensure request, navigation failure, lost response with no replay, session expiry, and late capability disposal after route departure. Existing account-isolation and stale-read tests remain green. HTTP fixtures are not real-provider preview proof.

Provider/cloud/AX evidence:
- Real local Chromium journey passed through dashboard Worker → Platform → Auth → PostgreSQL (1280×720 and 375×812). Added real authorized/unknown-Project workspace reads and overview reload checks. DB read fixtures replace Project provisioning; no real provider preview was claimed. The existing pagination fixture now has distinct activity timestamps because UUIDs generated within one millisecond have random payload ordering. Owned fixtures were cleaned up and the launcher stopped.
- Added explicit `tests/cloud/control-panel-preview.cloud.test.ts`, run with `VIBEEASY_DASHBOARD_TEST_URL=http://localhost:5173 corepack pnpm test:cloud tests/cloud/control-panel-preview.cloud.test.ts` and the existing cloud-backed launcher. The development Platform release `a17a93a81f719385169e15437c37d153f1a45d1a` returns HTTP 200 for identity but fails the existing `ControlPanelIdentitySchema` scoped-account contract; the current BFF correctly returns 503. The final smoke fails this direct preflight before provider provisioning. Two earlier attempts reached the same dashboard-identity failure; their owned Projects/repositories were cleaned up. The cloud launcher was stopped. That initial run was not a preview/cloud pass. The subsequent deployed acceptance below resolved this blocker; no hosted-assistant AX pass is claimed.

Docs impact: updated `docs/control-panel-frontend.md` and `docs/configuration.md` for the observation/ephemeral navigation convention and preview-coordinate projection.

Deviations from task: reconciled stale Task-96 dependency with the authoritative queue order; production presentations remain with Task 96. The initial cloud acceptance was blocked by deployed identity-contract skew; the authorized development rollout resolved it, and the deployed smoke passed.

Follow-ups intentionally not done: production state/history/actions/settings, real assistant/mobile acceptance, and separate GitHub read-after-create visibility hardening.

### Authorized development rollout and deployed acceptance

After the user requested deployment and resolution, `corepack pnpm deploy:development` succeeded through the existing Doppler `dev_ops` / Wrangler path. It published the checked working tree (release label from base HEAD `3b3777c0fae9200ff1c6074706bfa2433cc41ef7`), including current scoped identity and dashboard assets. Worker version IDs: Auth `97b4e616-73fe-43bb-9eba-0659e336dc93`, Platform `86ebd299-599e-4060-a954-ef89e91a12dd`, dashboard `5745c5c0-384d-4ce3-af81-a17a89d00ad9`. Container image layers were unchanged.

The first post-rollout run proved the identity contract but exposed one GitHub `vibeeasy/dev` read returning missing immediately after creation. Private Workers evidence classified it as `GitHub development branch was not created`; subsequent provider inspection verified the branch actually existed. The exact owned repository was inspected and deleted before another fixture was created; no blind replay of the failed creation was used. The next run exposed a harness mismatch: its extra Workspace was different from the dashboard's natural personal Workspace. The focused cloud fixture now resolves that existing personal Workspace through the canonical DB helper and uses natural public Project creation without a Workspace selector; completed service behavior was preserved.

`corepack pnpm test:cloud tests/cloud/control-panel-preview.cloud.test.ts` passed against the actual deployed `https://dash.vibeeasy.dev` in Chromium (one test, approximately 97 seconds). No hybrid launcher, HTTP response mocking, or provider substitution was used. It proves scoped Platform identity, dashboard sign-in, real Project creation/list/selection, development state, real Sandbox startup, canonical HTTPS preview/bootstrap redirect, generated application's initial marker, detached opener, host-only HttpOnly/secure preview cookie, absence of Better Auth cookies on preview, and no capability in dashboard local/session storage. The world completed owned Project/repository/Sandbox/Workspace/user cleanup and closed browser/database clients.

The final repository gate passed typechecking, tests, dashboard build, live-D1, conventions and architecture checks, then stopped on formatting in two concurrently edited dashboard shell files. Formatting/import ordering was corrected without changing their behavior; lint and all remaining documentation, configuration and Sandbox checks then passed. Existing lint warnings remain warnings.
