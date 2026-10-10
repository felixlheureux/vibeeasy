# Task 381 — Coherent Dashboard Recovery and Session-State Views

**Status:** Complete 2026-10-10. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 370 and preceding view changes through 380. **Successor:** [382](382-dashboard-view-quality-acceptance.md).

## Task-size gate / goal

One outcome: existing common route/session/read-error surfaces have coherent hierarchy and appropriate recovery without confusing unavailable data, an expired session and an unknown write outcome. At most three milestones across the existing fallback presenters and their composition. Do not create an error framework or rewrite every feature's state machine. If more than three independent behavioral owners need repair, split the specific repair before coding.

## Required context and exact starting map

Read frontend safe errors/private lifetime, testing, dashboard-view-design and debugging.md. Start from:

```text
apps/control-panel/src/app/dashboard-page-error.tsx
apps/control-panel/src/app/app.tsx and app.test.tsx
apps/control-panel/src/features/projects/components/read-error.tsx
apps/control-panel/src/features/auth/components/session-view.tsx
apps/control-panel/src/routes/                 # actual not-found/public fallback definitions
apps/control-panel/src/lib/errors/             # existing safe mapping/reporting, inspection only
```

Task 370 supplies the actual disposition of loading, denied, not-found, expired, unexpected render and stale-chunk surfaces. Preserve current implementations that already satisfy the target. Feature-specific Database, credential and mutation outcomes belong to their preceding tasks; do not replace them with a generic catch-all. Current DashboardPageError calls the existing reporting seam, retains navigation, and resets/invalidates the Router from explicit Try again. Trace exact recovery before editing.

## A–G engineering gate

**A/B:** current safe code/error mapping, Query/Router reset and SessionView own truth and recovery. Shared presentation can accept heading/body/action slots, not inspect unknown error messages or choose retry policy. Reuse `SectionHeader`/surface variants only where dependencies remain safe for a fallback.

**C:** preserve existing retry/inspection and account-scope suspension. Background refresh does not discard usable same-scope data or steal focus. Reset of a read/render failure must not replay a mutation, recreate a Project, remount an unaffected frame or start compute. An expired session and a temporary service failure remain different. Do not add automatic reload loops or suppress errors to preserve a pretty page.

**D:** no raw stacks/provider messages, full URLs, signed capabilities or credentials. Safe existing error/operation IDs remain available when currently supported. Private child errors retain authorized shell navigation; a public/outer failure must not render private menus or read a Project/account. Reporting failure must never replace the original error.

**E:** confirm the installed Router/Query error-boundary reset contract where needed. WAI status guidance and accessible error summaries inform announcements; they do not require announcing a whole page on every refresh. No error-library upgrade or new telemetry client.

**F:** no new polling/retry/delay/chunk-reload counter, theme store or env setting. Layout uses existing tokens and readable widths. Intentional 44px targets and shared focus treatment remain.

**G:** safe error -> existing mapper/presenter -> readable message; explicit recovery -> same operation owner -> bounded observed request; identity change -> existing guard -> no stale view; fallback rendering -> no feature-provider requirement. Visual review includes failures, not just normal pages.

## Locked state and composition map

- **Initial loading:** reserve the current expected content shape when useful, one concise announcement, no fake records or control states. Never show Off, no Projects or not published solely because data is absent.
- **Background refresh/read failure:** keep still-permitted known content where current policy allows, with truthful refreshing/stale/failed-observation notice and local retry. Do not describe a retained observation as newly confirmed.
- **Permission/not-found:** current canonical safe message and a real navigation exit. Do not leak which inaccessible Project exists or offer an action the server forbids.
- **Expired identity:** suspend private UI and use existing reauthentication/return behavior. Do not replace authentication with an onboarding screen or treat all 403/5xx as logout.
- **Unexpected route/render error:** bounded message, explicit Try again and navigation; retain functioning shell when the boundary allows. No dependency on the failed query, reporting SDK or heavy feature module.
- **Unknown write:** preserve the feature's explanation and authoritative inspection path; it is not an ordinary read retry and not converted to a global empty/error template.

Use a compact icon only when it communicates state, one clear heading, short explanation and existing actions. Avoid giant full-screen illustrations, diagnostic walls of text, redundant toasts or a grid of equal-weight choices. Keep one main landmark/heading context and sensible focus after explicit navigation/recovery. Do not automatically focus on a background poll or reannounce an unchanged message.

## Implementation milestones

### 1 — Map current fallback owners and minimal presentation reuse

Use 370's inventory to identify actual inconsistencies. Preserve the existing separation between route failures, identity lifetime, feature read errors and mutation unknown outcomes. Refine the common presentations, using a small shared slot-based presentation only if two real fallback owners need the same semantics and it does not depend on a failed provider. A common margin is not justification for an abstraction.

**Gate:** fallback components render without private data or a working reporting service; current route/session ownership is unchanged.

### 2 — Exercise recovery without side effects

Run existing controlled failure cases for fetch/contract/render/permission/session and account A-to-B late results. Verify exact explicit retry owner, reset order and stable retained data. For each changed recovery action count the relevant request and assert no mutation/ensure/capability issuance. Retain the original error when telemetry throws. Preserve current safe chunk-load handling; a missing/new chunk-recovery feature is a separate task, not invented here.

**Gate:** no automatic retries/reloads, fake success/empty state, scope leakage or mutation replay; unknown outcomes remain owned by their feature.

### 3 — Inspect failure views and clean final proof

Open actual post-change compiled screens for representative safe errors, short/long copy, dark/light, mobile, keyboard and 320px reflow. Verify visible focus, reachable exit/retry and unaffected shell content. Run focused tests after removing temporary fault routes/overrides and then affected/final checks. Retain bounded synthetic negative fixtures in their test owners, not deployed demo routes. Update precise current error/UI docs.

## Verification and non-goals

Start with actual selected `src/app/app.test.tsx` and existing read-error/session/render-boundary tests. Use the maintained local HTTP failure fixtures; do not take down a shared environment or provision cloud resources. Complete actual dashboard type/build, architecture/docs and fresh final gate on the cleaned candidate. Preserve test discovery/thresholds and existing provider evidence.

No generic error bus, new Sentry SDK (111–113 remain later), new auth flow, automatic Project creation, arbitrary retry instruction from server text, shared state persistence or customer-frame access.

## Acceptance criteria

- [x] common existing fallback views have coherent useful hierarchy without collapsing distinct states;
- [x] safe messages, identity isolation and available shell/navigation survive correctly;
- [x] explicit recovery calls only its existing owner and never replays a mutation or wakes compute;
- [x] background/unknown outcomes remain honest and do not erase permitted useful state;
- [x] actual mobile/theme/keyboard/error screens and focused negative behaviors were inspected;
- [x] clean final validation, active docs and residue report are complete.

## Completion report

```text
Changed/preserved fallback owners and state mapping:
Engineering evidence (safe mapping, reset/lifetime, trust, token ownership):
Research/pinned reset behavior:
Recovery request counts and no-side-effect proof:
Focused/compiled/final checks and limitations:
Rendered state review:
Docs impact and deviations:
Follow-ups not absorbed:
Debug residues: removed / intentionally retained with owner / unresolved:
```


## Implementation and validation record — 2026-10-10

Authoritative owners: Router route/outer boundaries, identity Query/SessionView and
feature-supplied read callbacks. Query owns server state; verified account scope owns
private lifetime. No mutation, provider, hydration or unknown-write owner changes.
Docs impact: control-panel-frontend.md, dashboard-view-design.md, testing.md and
README.md implemented-status descriptions.

Research: checked current official [Router error recovery](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading),
[QueryClient reset](https://tanstack.com/query/latest/docs/framework/react/reference/classes/QueryClient)
and [WAI status guidance](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).
Pinned Router 1.170.41 CatchBoundary resets its captured state; Query core 5.104.1
resetQueries resets matched reads and refetches active queries. Existing reset order
is retained; no dependencies, chunk-reload mechanism or retry policy changed.

Focused diagnosis: the request counter used Playwright-style `request.method()`
against MSW’s native Request, whose method is a string property. That fixture
exception prevented a valid identity response; product session policy correctly
showed unavailable. Replaced counting with a transparent spy over the existing fetch
transport, retaining MSW response handling. Product retry/lifetime semantics needed no repair. Clean
focused app/read/isolation proof then passed 34/34. Type/build and compiled recovery
48-state width/theme matrix passed. Safe original errors survive throwing reporting.

Final gate preflight: question is whether the cleaned presentation/test candidate
passes every deterministic owner with no regressions to retained features. Focused
34/34, type/build and compiled browser recovery provide new candidate evidence;
none can prove repository-wide constraints and retained behavior. Run fresh
`corepack pnpm check --summarize`, existing uncached graph, local disposable fixtures;
no deployment/cloud resources. Existing owner teardown cleans containers/listeners.
Temporary visual runner/captures are removed before final gate; bounded failure
summary above is retained, rather than raw stacks or private trace data.


Broader compiled proof first failure: the new recovery fixture saw a Project read
in a subsequent public scenario (recovery-browser.ts public-request assertion).
Hypothesis: its child-exit click started navigation but the fixture changed state
before the destination/read completed. The focused run happened to settle first;
the broader scheduling exposed the gap. Correct the owning fixture to await the
actual Guide heading or recovered Project link after exit; no sleeps/retries or
product correction. Run only recovery against normal compiled assets, then the
maintained integrated browser owner. Existing final deterministic gate remains
running; presentation source and unit assertions are unchanged by this fixture fix.


Retained state map: LogoLoader initial identity check; CredentialsForm on confirmed
expiry (deep-link return preserved); canonical 403 permission explanation; feature
ReadError closed 401/403/404 mapping and supplied read callback; same-scope stale
observations, account A→B late-result fencing, Form/frame lifetime and every unknown
write remain in existing owners. Native Auth safe failure/continuation/loading
presentation is preserved from 379/380 and its unchanged owner tests. No new stale
chunk detector or reload loop was added. Outer fallback retains its existing explicit
reload link. Private child has an h2 under the shell title; public fallbacks have one
h1/main and no private menu. No raw error body is passed to RecoveryContent.

Render review: inspected actual compiled 1440px child/read errors, 320px session
outage/denial/expiry/not-found/child/read screens in light/dark and the settled native
keyboard focus ring. Text wraps inside readable bounds, child navigation remains
visible, and no fake empty data appears. The same matrix checks 375/640px reflow,
44px retry targets, native Tab/Enter and exact read counts. This proves synthetic
presentation, not hosted auth/provider behavior. Temporary screenshots and runner
were removed after inspection; listener/browser teardown completed.


Fixture settlement result: focused corrected 48-state recovery matrix passed;
clean focused component/read/isolation 34/34 and dashboard tooling typecheck passed;
maintained complete `test:design-system` then passed, including retained shell,
Form/frame/account lifetime and all existing view owners. First fresh repository
gate passed 32/32 tasks, zero cached, 1,960 tests (dashboard 296).

Final clean-candidate preflight: browser navigation settlement is the only change
since that gate. Its focused and integrated proof now pass and temporary runner is
removed. Run the required fresh full gate once for these final exact script bytes;
no cheaper test establishes the complete final graph. Same local-only target and
owned disposable-fixture teardown; no new provider/deployment resources. This is
final acceptance, not another experiment at the resolved browser boundary.


## Completion report

Changed owners: RecoveryContent supplies provider-free semantic heading/body/actions
for DashboardPageError, root error/not-found, App outer boundary and SessionView.
Feature ReadError keeps its mapping and read owner, with a 44px retry target.
Render boundaries contain reporting exceptions. Existing reset/invalidation order,
identity guards, background content, unknown outcomes and safe chunk reload remain.
No public schema, retry constant, theme token, provider/runtime or auth flow changed.

Recovery evidence: invalid child search retry makes zero additional requests and
retains the same navigation; root recovery makes one identity GET; outer fallback
renders without providers/reporting and explicitly returns to credentials. Session
outage recovery makes one identity GET followed by its ordinary Projects read;
Project-read retry makes one Projects GET. No POST/compute/capability call is allowed
by these fixtures. 401 identity invalidation remains scoped; 403/404 remain safe
permission messages. Existing account-late-result, stale-data and unknown-write
assertions pass in the complete owner suites.

Validation: clean focused 34/34; dashboard typecheck/build; compiled 48-state recovery
review and maintained complete design-system Chromium suite passed. Final fresh
`corepack pnpm check --summarize` passed 32/32 tasks, zero cached, 1,960 tests,
including 296 dashboard tests. Final summary is the normal ignored tooling artifact
`.turbo/runs/3KVcRpiGHsesbyKXIAQDsK12kOz.json`. Docs/architecture and diff checks passed.
No cloud/provider deployment or hosted acceptance was required or claimed.

Docs impact: updated frontend recovery ownership, dashboard implemented composition,
testing fixture ownership and docs/queue status. Research links and pinned reset
source behavior are recorded above. No task-scope deviation or new feature was
absorbed. Task 382 retains integrated remaining-view acceptance; Sentry remains later.

Debug residues: removed temporary runner, captures and diagnostic logs; browsers,
contexts and listeners closed through existing finally teardown. Durable named
negative fixtures remain with their unit/browser owners. Normal ignored build/Turbo
outputs are intentionally retained as validation artifacts, not debug configuration.
No unresolved owned resources or instrumentation remain. Next executable: 382.
