# Task 33 — Closed-Beta Human Control Panel — Parent Plan

**Status:** Complete — 2026-10-06 for the approved observation scope; deployment controls remain deferred and Task 103 is superseded.

**Priority:** P0

> **Parent plan — do not assign directly.** Its child tasks are independently reviewable UI/foundation slices. The execution queue in [README.md](README.md) is authoritative.

## Goal

Provide minimum human oversight to authenticate, find/open Projects, inspect development/production state, open preview, and follow automatic deployment progress during closed beta. Deployment controls remain deferred; lifecycle/settings UI is excluded.

## Locked product invariants

- Auth Worker remains the Better Auth identity/session owner; Platform independently authorizes product requests and owns business semantics. No second auth, user/session database, frontend business state machine, or provider access from UI/BFF.
- `dash.vibeeasy.dev` is the only deployed human control-panel origin. It currently reaches development Auth/Platform through server-side configuration; production cutover preserves the hostname. No separate dev dashboard or browser environment selector.
- Same-origin adapter/handoff preserves host-scoped HttpOnly credentials and explicit origin/CSRF checks. Never broaden cookies to `.vibeeasy.dev`, put long-lived credentials in browser storage, or trust browser-supplied internal identity assertions. Preview origins never receive dashboard/Auth credentials.
- Browser UI consumes runtime-validated shared public contracts and canonical safe errors/recovery actions. No provider credentials/IDs/internal runtime coordinates, raw stacks, message-substring policy, or arbitrary executable recovery instructions.
- List/search/history use bounded server cursor semantics. Stable public Project IDs own routes. No hidden current Project or browser-created identity/idempotency machinery.
- Unknown mutations require authoritative inspection before retry. No fake optimistic Project, repeated unknown POST, cancellation-as-rollback claim, or locally invented success.
- Verified auth lifetime scopes private caches. Account transitions cancel/discard/fence old data, callbacks, forms and route state. Query retention is not authorization or account isolation.
- Preview capabilities are requested on demand from Platform, never reconstructed, persisted, prefetched as ordinary metadata, or sent to analytics. Generated applications open isolated from the dashboard.
- Active/current Platform state determines production truth, not latest timestamps or Workflow/provider diagnostics. Refresh/polling is bounded and cancellable; assistants can change Projects outside the dashboard.
- The panel is human oversight, not an IDE, terminal, embedded LLM chat, or team/org administration product.
- Successful zero-Project state is beginner onboarding, not an error fallback or blank grid. Primary first/new-Project flow is AI-first; infrastructure/framework/database questions stay out of it. Technical connection details use progressive disclosure.
- Getting started remains discoverable after Projects exist. Client guide content has one maintained owner and current official evidence. Selecting/copying a guide does not prove connection.

## Frontend implementation contract

[docs/control-panel-frontend.md](../docs/control-panel-frontend.md) owns required stack, selected `bIkeymG`/Vega UI, state/feature/package/config ownership, query keys/options, error boundaries, accessibility and enforceable rules. [docs/testing.md](../docs/testing.md#control-panel-tests) owns minimal behavioural tests and real backend/browser evidence. Do not maintain a competing dependency list or folder convention in this parent.

Task 99's deployed auth proof remains completed. It is not evidence that the shell already implements the full frontend guide. Tasks 159–160 close that gap before product UI grows; do not resize Task 99 or weaken its cookie/Platform boundaries.

## Executable child tasks

1. [99 — Authenticated shell](99-control-panel-authenticated-shell.md) — completed secure human auth/session foundation.
2. [159 — Frontend foundation](159-control-panel-frontend-foundation.md) — actual shadcn CLI preset, required tooling, strict runtime type boundaries, reference shell/fallbacks and conformance checks.
3. [160 — Data boundary and cache isolation](160-control-panel-data-boundary-and-cache-isolation.md) — validated shared transport, browser-safe config, typed scoped Query ownership and verified identity-lifetime recovery.
4. [100 — Projects page](100-control-panel-projects-page.md) — authoritative recent list/search, optional advanced create and stable open routes; consume the foundation rather than reinvent it.
5. [157 — Beginner onboarding and persistent help](157-beginner-first-project-onboarding-and-persistent-help.md) — client-specific connection guidance and AI-first start flow, using [Task 158's conversational playbook](158-conversational-project-workflow-and-continuity.md).
6. [101 — Project overview and preview](101-control-panel-project-overview-and-preview.md) — truthful development/production summary and fresh canonical preview capability.
7. [102 — Production overview and deployment history](102-control-panel-deployments.md) — establish the Project Overview/Deployments information architecture and read-only current/history/step UX after Task 98.
8. [256 — Deployment controls and live release UX](256-control-panel-deployment-controls-live-release-ux.md) — adaptive active-release observation complete; retry/cancel controls deferred by direct user instruction on 2026-10-06.
9. [103 — Lifecycle and recovery](103-control-panel-lifecycle-and-recovery.md) — superseded before implementation; lifecycle/settings UI is out of Phase-K scope.
10. [257 — Phase K Project workspace UX coherence](257-phase-k-project-workspace-ux-coherence.md) — final desktop/mobile/accessibility/visual acceptance across the existing Overview and Deployments surfaces only.

Task 158 remains an MCP operating-contract task, not a second dashboard workflow engine. Execute it before Task 157. After 101, run Task 35's development-only cross-assistant/mobile gate before production work. Phase K executes 102 → 256 → 257. Task 103 is superseded and must not be implemented unless a human explicitly reintroduces lifecycle/settings UI. Tasks 111–112 later own server/browser Sentry adoption, reusing the foundation's single reporting seam.

## Parent completion condition

Complete Tasks 99–102, 159–160, 157, 256 and 257, plus the required related Task-158/deployed development-loop evidence. Task 103 is superseded. The control-panel smoke must prove human oversight through the real backend without a second business/auth implementation, private cache leakage, preview-visible credential, or dependence on mocked API fixtures.

Do not implement this parent directly or fold future production/observability work into the foundation tasks.


## Phase-K closeout — 2026-10-06

Tasks 102, 256 (live refresh only) and 257 complete the approved Overview /
Deployments workspace. Task 257 records the final desktop/narrow/light/dark,
keyboard, truthful-state and real local backend browser acceptance plus the
26-task/1,552-test deterministic gate. Earlier auth/onboarding/development-loop
acceptance remains in its completed child tasks and Task 35. This closes the
parent for the approved scope; deferred controls are not claimed as passed.
