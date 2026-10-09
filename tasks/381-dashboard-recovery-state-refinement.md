# Task 381 — Coherent Dashboard Recovery and Session-State Views

**Status:** Queued. **Priority:** P0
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

- [ ] common existing fallback views have coherent useful hierarchy without collapsing distinct states;
- [ ] safe messages, identity isolation and available shell/navigation survive correctly;
- [ ] explicit recovery calls only its existing owner and never replays a mutation or wakes compute;
- [ ] background/unknown outcomes remain honest and do not erase permitted useful state;
- [ ] actual mobile/theme/keyboard/error screens and focused negative behaviors were inspected;
- [ ] clean final validation, active docs and residue report are complete.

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
