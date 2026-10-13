# Task 440 — Start the Dashboard Preview Only After an Explicit Click

**Status:** Complete locally — 2026-10-13; no rollout,434 owns hosted acceptance. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [439](439-human-preview-start-operation.md). **Next:** integrated [434](434-container-browser-hosted-acceptance.md).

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

- [x] Selected Working view checks eligibility automatically without starting compute, app or iframe.
- [x] An eligible active workspace shows Available + Start preview even with no development process; inactive/unknown/fenced evidence cannot enable it.
- [x] One click invokes439 once while pending, then opens the validated existing window only after successful startup.
- [x] Refresh/readiness changes never initiate or replay startup; stale/unknown/auth/route/account/Project outcomes are handled truthfully.
- [x] Healthy frame/HMR, privacy, setup/Live behavior and accessible responsive presentation are preserved.
- [x] Focused/compiled/fresh deterministic proof and current docs match the runtime-backed flow;434 retains hosted obligations.

## Stop / report

Stop at this human-controlled flow. No runtime startup logic in UI or permanent extra endpoint alias. Report TEMPLATE fields, actual rendered review, request counts, retained-frame/privacy evidence, tests/unrun hosted checks, deviations and debug residues.


## Implementation / verification record — 2026-10-13

Authoritative path: scoped workspaceQuery → PreviewOpen/WorkingAppViewer click →
requestPreviewStart canonical parser →439 Cookie-only BFF/human service →438
active-only runtime → validated existing iframe. Query owns observations; React
owns pending/viewing/capability; account/Project keys and controller identity fence
late completion. No new durable state, provider behavior or runtime budget.
Docs impact: control-panel-frontend.md + first-project-experience.md + testing.md;
configuration/design-system/agent-interface reviewed, unchanged owners.
React event/effect guidance (https://react.dev/learn/separating-events-from-effects)
and TanStack v5 cancellation (https://tanstack.com/query/v5/docs/framework/react/guides/query-cancellation)
checked alongside pinned React19/Query5 source patterns: startup stays in a handler,
scoped reads consume the Query AbortSignal; cancellation does not roll back startup.

First-failure record: local compiled launcher initially lacked root Vite resolution,
then sandbox denied loopback listen. Moved the launcher into the existing dashboard
scripts owner and used approved owned local-browser execution. UI65/66 first failure
was stale Checking copy, corrected without timeout changes. Compiled startup/security
journey reached the final unavailable fixture: app-unavailable had retained explicit
startup eligibility, so actual Available was correct. Updated only the fixture to
supply unavailable eligibility. Context/browser/server cleanup completed on failures.
Earlier build completed with a sandbox-only Wrangler log-write warning; no deployment.

Costly verification plan: scoped compiled embedding/native-HMR run answers whether
real Chromium under compiled CSP preserves first-load inspection, private frame,
keyboard/pending feedback and Vite updates across explicit startup. Unit fixtures
cannot prove browser security or actual sockets. Local synthetic identity/Project;
exact owned native container/checkout/browser/server teardown. No cloud target or
customer Project. Fresh full gate follows focused proof on the cleaned final candidate
because task acceptance requires all deterministic lanes; reuse repository-owned
Testcontainers/workerd cleanup, no reset/timeout/retry changes.434 owns hosted rollout.

Human steering: Available uses the existing semantic success (green) badge in both
appearances. Component and compiled fixture assertions enforce `data-tone=success`.
Native-HMR launcher reached fixture setup and failed before container creation:
package cwd resolved templates/basic beneath apps/control-panel. The retained helper
now derives its template path from import.meta.url; no runtime change or timeout
adjustment. Owned checkout/browser/server cleanup completed. Re-run this focused
journey after the tone rebuild, then the fresh repository gate.

Focused final candidate: overview53/53 + queries13/13 + uncached client3/3 passed.
Compiled embedding passed actual Chromium/CSP, zero pre-click startup, duplicate
pending suppression, explicit retries/return, real503 first-load rejection and
embedding/form/frame-ancestors privacy. Native HMR passed connect/update/compiler
error/recovery/disconnect/reconnect, one iframe and one startup capability, with
production bridge exclusion and exact container/checkout/browser/server cleanup.
The package-cwd failure was corrected at the fixture owner, no provider/runtime
change. Final fresh full repository gate is now ready; build/type/DB/workerd/static
coverage cannot be replaced by UI fixture proof. No cloud targets/resources admitted.


## Completion report

Implemented: click-only human preview startup on an eligible already-active
workspace, green Available badge, accessible pending/inline recovery, updated
Project handoff copy and retained private iframe/HMR lifetime. Navigation-only
client glue removed; the actual retained cloud navigation helper and local/security
fixtures still use preview-url, so its server/BFF route remains navigation-only.

Engineering evidence:
- Authoritative path reused: scoped Query/client →439 BFF/human service →438 runtime;
  source/process startup remains backend-owned, with no dashboard ensure fallback.
- Invariants/concurrency: one pending controller; route/view/account/Project/stop
  teardown aborts local waiting and rejects late results; refresh never sends POST.
- Config ownership: dashboardQueryPolicy cadence and dashboardDevelopmentProfile
  local browser coordinates; no new runtime knob, timer or provider binding.
- Frontend proof: canonical shared schemas and safe errors; capability outside Query,
  mutation history, links/copy, storage and telemetry; no artificial fieldless Form.
- Shortcuts avoided: no automatic start/replay, iframe-load-equals-health, process
  stop on unmount, new preview stack, source repair or weakened trust/fencing.

Research: official React event/effect and TanStack cancellation guidance linked
above; existing pinned startup/schema/preview paths reused. Provider behavior and
security mechanisms are unchanged; local fixture observations are not cloud proof.

Tests: focused overview53/53 + query13/13 + client3/3; full control-panel398/398.
Affected typechecks/build, architecture/docs passed. Fresh `corepack pnpm check`
passed32/32, zero cached,6m18.244s, including Platform unit647/647, Worker85/85,
real PostgreSQL524/524 and root357/357. Final compiled embedding/CSP journey passed
again against the gate-built assets. Native HMR passed actual Vite/Chromium
update/compiler error/recovery/disconnect/reconnect, one iframe and one capability,
plus production bridge exclusion and exact owned cleanup.

Failure/recovery evidence: zero requests before click despite refresh/focus/active
no-server observations; one request with duplicate pending input; safe unknown
inspection without replay; explicit retry after frame503; unsafe/cross-Project
capability refusal; stale route/Live/Project/account/stop result rejection; invalid
auth teardown and healthy-frame retention through transient reads/help/theme/resize.
Compiled security proof retains sandbox/no-referrer/CSP, same-origin isolation,
blocked top navigation, allowed forms and rejected foreign frame-ancestors.

Rendered review: inspected actual compiled before/after1280px and375px light/dark.
Green Available remains distinct from Ready; the existing calm canvas presents one
clear Start preview action, readable pending/error announcements, wrapping controls,
keyboard Enter/focus and no horizontal overflow. Synthetic screenshots reviewed
privately, with redacted observations retained here instead of artifact residue.

Provider/cloud/AX evidence: no deployment, hosted run or supported-host image claim.
434 owns matching hosted explicit startup/no-wake/auth/iframe/HMR and browser drain.
The full gate retains scripted AX; MCP inventory/contracts are unchanged by440.

Docs impact: updated control-panel-frontend.md, first-project-experience.md and
testing.md; parent435/queue record local completion without closing hosted scope.
Deviations: a small explicit compiled launcher reuses the existing embedding/HMR
fixtures instead of provisioning unrelated journeys. The old navigation-only API
remains because retained acceptance consumers still use it. No timeout/test/trust
weakening. Follow-ups intentionally not done:434 rollout/hosted acceptance and418–421.

Debug residues: temporary launcher removed; exact task-owned screenshots/full-gate
log removed after preserving the bounded evidence above. Native container/checkout,
browser contexts and loopback server closed; no customer/cloud resources admitted,
no temporary product probes or debug configuration. Final diff retains only intended
product/test/docs/task changes; no intentionally retained or unresolved debug residue.

Clean-candidate follow-up after artifact removal: focused69/69 passed again; final
docs check and git diff whitespace check passed. No implementation changes followed
the fresh full gate; final updates only record evidence/current queue and green-badge
documentation.434 is next;435 remains open until integrated hosted acceptance.
