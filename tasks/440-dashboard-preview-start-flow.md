# Task 440 — Start the Dashboard Preview Only After an Explicit Click

**Status:** Queued — 2026-10-12. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [439](439-human-preview-start-operation.md). **Next:** integrated [434](434-container-browser-hosted-acceptance.md).

## Task-size gate

One outcome: selected Project Working view presents eligibility and invokes the new preview-start action only on a human click. Two milestones across existing scoped query/API and viewer lifecycle. Backend and native startup are prerequisites, not reimplemented here.

Target one reviewable PR of roughly 30–90 minutes of focused human-equivalent implementation, normally a few hundred changed implementation lines. If the actual native/consumer work exceeds that boundary, split before coding; do not enlarge this task or alter in-flight scope.

## Engineering-quality gate

**A/B — path/pattern:** Projects table → selected Project route → WorkingApp → PreviewOpen/WorkingAppViewer → scoped workspaceQuery/API →439 human action → existing previewNavigationUrl/iframe. Reuse owned Button/StatusBadge/ReadError and HMR validation.

**C — state:** Query owns server observations; Router owns Working/Live; React owns current viewing intent, transient capability and frame. No effect-driven start when status becomes Available. One pending UI attempt, cancellation/late-result rejection on route/account/Project replacement, and no persistent auto-open preference.

**D — trust:** preserve human BFF/cookie admission, exact selected-Project HTTPS/path validation, no-store, sandbox/CSP and no-referrer. Keep capability outside Query/mutation cache, URLs, local storage, links/copy controls and telemetry. Cancellation cannot promise server rollback.

**E/F — evidence/config:** current effect and armed ref automatically POST preview-url; refresh/readiness transitions can re-arm. Replace that action with a handler for439. Keep dashboardQueryPolicy as sole cadence owner, with eligibility-aware bounded refresh and no background polling or unexplained timers.

**G — rule/owner/proof:** shared startup/readiness schema → api.ts decoding and independently validated server; Query scoped keys/abort → stale account/Project proof; existing components → actual desktop/mobile light/dark/keyboard review; safe errors → bounded in-surface recovery. This fieldless button is not a TanStack Form input form.

## Goal / required context / map

Read root and apps/control-panel/AGENTS.md, docs/README.md, control-panel-frontend.md, design-system.md, first-project-experience.md, agent-interface.md, configuration.md, testing.md, debugging.md, parent 435 and TEMPLATE.md. Inspect features/projects/components/{preview-open,working-app,projects-table}.tsx, features/projects/{api,queries,readiness,preview,working-app-message}.ts, selected Project routes, overview/query tests and existing compiled embedding/HMR fixtures.

Projects → select Project → Working automatically checks the already-existing workspace. **Available + Start preview** means eligible to start even when the dev process is not running. The button performs startup through 439, then opens the app in the current window.

## Locked interaction contract

| State/action | Required behavior |
| --- | --- |
| Enter Working / refresh status / focus or reconnect | Non-waking scoped observation only; never call ensure, preview-start or navigation-capability POST automatically. |
|436 confirms start eligibility | Show Available and enabled Start preview; no iframe yet. Do not require development_process running or preview HTTP available. |
| Inactive/starting/fenced/unknown/old-server fields missing | Show truthful unavailable/checking/recovery help; no enabled start and no fallback ensure. |
| Click | Submit one439 request, disable duplicate input, show accessible Starting preview feedback. Backend rechecks active workspace and owns process startup. |
| Success | Validate capability and mount existing iframe; keep authoritative first-load inspection, not load-event-equals-health. |
| Failure/unknown/workspace went inactive | Inspect state and show safe recovery. A returned error is not an indefinitely pending call; no automatic POST retry. A later deliberate eligible click respects backend fences. |
| Healthy frame / ordinary refresh/theme/help/resize/HMR | Preserve current frame and app state, with exact origin/window message validation. |
| Definite stop, auth invalidation or route/view/Project/account change | Existing teardown; ignore late responses. Returning requires a new click; do not stop a shared app process solely because the iframe unmounted. |

Keep the Projects collection table without per-row runtime probing. No full-size/popout replacement, new stop/restart control, dashboard workspace-start button, Live changes or extra browser service.

## Implementation playbook

### Milestone 1 — explicit startup and honest presentation

Replace automatic capability acquisition/re-arm with the Start preview handler. Use436 eligibility for the pre-start state; use actual process/HTTP/frame evidence for post-click loading/running. Reuse439 typed API outside capability caches. Adapt existing bounded readiness refresh to these states without endless cold polling or automatic mutation.

Remove the old viewer requestPreviewUrl consumer. Inventory remaining navigation-only endpoint consumers with439; retire unused client/server glue only when actual callers and retained fixtures are migrated. Never change the old route into an implicit startup alias.

### Milestone 2 — coherent interaction and rendered proof

Update current overview/query and compiled viewer fixtures. One request-count journey must prove active/no-server Available → no startup on refresh/transition → click → one request → app frame, with duplicate pending input rejected. Retain stale account/Project response, unknown start, first-load failure, invalid capability and transient-read/healthy-frame cases. Migrate real dashboard preview fixtures to explicit click while keeping auth/HMR/application assertions.

Review actual compiled before/after desktop and narrow mobile light/dark with keyboard/focus and pending/error announcements. Update control-panel-frontend lifecycle, first-project-experience and relevant handoff copy. Preserve completed UI task evidence.

## Failure/recovery / verification

Availability can expire; trust the server's refusal and refresh, never call agent ensure. Source fences get accurate handoff. Unknown startup response may leave a running app but cannot auto-open or replay; a new click is deliberate and backend-admitted. Healthy frame plus transient observation failure retains existing state.

Run corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/features/projects/overview.test.tsx src/features/projects/queries.test.tsx from repository root, confirm nonempty selectors, then current compiled working-app-embedding/HMR harness under its real headers, affected type/build/architecture/docs and fresh corepack pnpm check.434 owns matched hosted inactive/active/start/HMR acceptance; no cloud campaign per UI edit.

## Acceptance criteria

- [ ] Selected Working view checks eligibility automatically without starting compute, app or iframe.
- [ ] An eligible active workspace shows Available + Start preview even with no development process; inactive/unknown/fenced evidence cannot enable it.
- [ ] One click invokes439 once while pending, then opens the validated existing window only after successful startup.
- [ ] Refresh/readiness changes never initiate or replay startup; stale/unknown/auth/route/account/Project outcomes are handled truthfully.
- [ ] Healthy frame/HMR, privacy, setup/Live behavior and accessible responsive presentation are preserved.
- [ ] Focused/compiled/fresh deterministic proof and current docs match the runtime-backed flow;434 retains hosted obligations.

## Stop / report

Stop at this human-controlled flow. No runtime startup logic in UI or permanent extra endpoint alias. Report TEMPLATE fields, actual rendered review, request counts, retained-frame/privacy evidence, tests/unrun hosted checks, deviations and debug residues.
