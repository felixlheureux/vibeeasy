# Task 356 — Compact Icon-and-Label Rail With Safe Mobile Navigation

**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Depends on:** Tasks 353–355, and the completed 302 route/workflow contract.
**Successor:** [357](357-project-surfaces-design-system-adoption.md).

## Task-size gate / goal

One shell outcome: replace desktop global top navigation with the approved narrow rail while retaining one navigation model and all session/focus/mobile behavior. Three milestones across route-aware layout, shell presenters and their existing tests. No page redesign, new navigation service or product features. Split before coding if this requires a new independently shippable routing model.

## Required context / authoritative starting map

Read design-system rail contract, frontend layout/state/preview rules, local AGENTS and debugging policy. Inspect current post-302 code:

```text
apps/control-panel/src/app/dashboard-layout.tsx
  DashboardLayout, NavigationEffects, route-aware navigation/account slots
apps/control-panel/src/components/shell/dashboard-shell.tsx
  DashboardShell, skip link, content layout
apps/control-panel/src/components/shell/site-header.tsx
  SiteHeader, finishRouteFocus, Sheet and account Dropdown lifecycle
apps/control-panel/src/features/auth/components/sign-out-button.tsx
apps/control-panel/src/components/brand.tsx and packages/ui/src/brand.tsx
apps/control-panel/src/components/ui/sheet.tsx; dropdown-menu.tsx
```

Search actual shell/navigation tests and SessionView boundary. Current menu `keepMounted`, path refs, `finalFocus`, post-close callbacks and guarded main focus are intentional. Do not replace them with naive `useEffect(() => focus(), [location])` or two duplicated account menus. Current routes/labels created by 299–302 override older task examples.

## Engineering-quality gate

**A/B:** route-aware application code supplies typed links, labels/icons/order and Account actions; shell presenters stay free of feature imports, Query/Router business logic and network calls. Reuse Sheet/Dropdown/SignOutButton rather than new menu implementations.

**C:** Router owns selection and context; React owns open overlays; existing identity scope owns teardown. Never store current route/Project or theme in another state mirror. Resize/theme/background read must not remount content, discard dirty Form, replace QueryClient or recreate iframe/capability. Navigation closes overlays only on relevant successful route changes, preserving focus moved by the user during close transitions.

**D:** a nav link is not authorization. Keep existing private SessionView/AccountScope boundaries, unknown sign-out behavior, menu state reset and no private persistence. User names/IDs remain normal text; no profile fetch/avatar service or external menu content. No auth/theme cookie widening or preview protocol change.

**E:** verify installed Base UI Sheet/Menu focus-return/render semantics and TanStack Router active matching/Link props. Follow native nav links, not ARIA menu keyboard semantics for page navigation; the existing account dropdown still legitimately uses its menu primitive. Avoid unsupported custom roving focus or disabled anchors.

**F:** use the theme/shared scales and one shell-owned 5rem rail dimension. No new RuntimeConfig, saved sidebar preference, hover expansion, resizer, arbitrary breakpoint JS or icon package. CSS handles ordinary responsive visibility, while interactive ownership remains singular.

**G:** navigation -> real Router links/deep links; overlay -> keyboard/Escape/click focus; account replacement -> existing guarded lifetime; no new I/O -> request-count/iframe-identity proof. Appearance alone cannot claim readiness or trigger resource creation.

## Locked layout and accessibility

Desktop: a persistent 5rem (~80px) rail; V mark/home at top; existing Projects and Guide main destinations with ~20–22px icons **above always-visible ~12px labels** in roughly 4rem items. Bottom account control uses an ~18–20px icon within >=44px target, opening the existing menu within viewport bounds. No fake profile/name/notification controls; New Project remains its post-302 action rather than another made-up destination.

Active entry has non-color distinction plus semantic current state; focus is distinct from hover/selection. Decorative icons `aria-hidden`, utility icon accessible name, logo link accessible name. Use public-route links, not buttons for navigation. Long labels must remain readable; don't replace primary labels with hover-only tooltips.

Keep one context/breadcrumb strip above the content and feature subnavigation inside the page. No wide second sidebar, no horizontal duplicate desktop Projects/Guide bar, no nested persistent navigation preference. Main/skip link remain unique.

Narrow screens: compact top bar with existing Sheet and same data/actions. Hidden navigation cannot retain tabbable duplicate controls, duplicate IDs or a second active sign-out state machine. Short desktop heights and zoom must not strand bottom utilities; use bounded rail overflow appropriately. Preserve native document scroll/scroll restoration or justify the smallest explicit scroll owner; no accidental double page scrollbars.

A cosmetic shell refactor must preserve `?app=working|live`, search filters, history/back, safe post-login return and private full-size App routes. No metadata fetch, preview prefetch or ensure on nav hover.

## Implementation choices open

A small local `navigation.ts` typed definition and rail presenter name are reasonable; reuse existing ownership if it already satisfies single definition. Exact CSS grid/flex/sticky technique is open within dimensions/focus/overflow requirements. A single responsive account-menu owner is preferable to duplicated hidden trees. Do not implement a generic recursively configurable navigation framework for two entries.

## Milestone 1 — Inventory and implement one shell arrangement

Record current routes, active matching, overlay closure/focus and account-state ownership. Add the smallest typed route/label/icon data source at the route-aware owner; render rail/mobile from it. Replace shell geometry with rail + context + content, leaving child features and session guard unchanged. Reuse the mark asset rather than cropping/changing canonical wordmark files.

**Gate:** normal/deep routes and main focus work, no duplicated nav model, no added API requests. Existing child element identity survives a shell rerender and theme change.

## Milestone 2 — Preserve mobile/menu/account lifecycle

Adapt existing Sheet/Dropdown placement and callbacks. Verify Escape returns focus to its correct visible trigger, navigation closes popup and focuses content only when appropriate, and late close transitions do not steal user focus. Account replacement unmounts private state; unknown/pending sign-out remains inspect-first and cannot be lost/replayed by resizing or closing utilities. Keep the same SignOutButton instance/lifetime policy.

**Gate:** keyboard/mobile/resize tests pass without new timeouts, `setTimeout` focus hacks or bypassed identity checks. All controls remain reachable at short viewport heights and 200% zoom.

## Milestone 3 — Actual shell review and documentation

Extend the local reference with the real shell presenter and synthetic slots only. Review actual dashboard routes in light/dark, 320/375px and desktop, including wide/long Project names and direct Account/deployment links. Preserve meaningful tests, replacing only old topbar-specific layout assertions with the new intentional arrangement. Add focused iframe-identity/no-extra-request proof rather than running physical cloud resets.

Update frontend layout and `apps/control-panel/AGENTS.md` from old topbar description to implemented rail, maintaining the state/security contract. Remove obsolete topbar-only markup/dead helpers and debug styles, not shared primitives still used. Final candidate must be compiled under existing CSP.

## Failure / recovery cases

Two entries marked current incorrectly -> fix Router matching, not hidden state. Popup closes after user focused new control -> no stolen focus. Hidden menu owns a pending signout -> preserve singular lifecycle. Theme/resize remounts iframe -> correct layout/component identity. 320px/short viewport clips utilities -> correct overflow/Sheet. Read refresh resets focus -> preserve pathname-driven behavior. A missing auth session still follows existing guarded rendering, never a rail-only fallback exposing private links/data.

## Verification ladder

Use selected shell/app tests and the current actual local Chromium fixture first; record filenames after inspection. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

Run real compiled-browser keyboard/mobile/appearance/nav proof via existing ownership, not giant snapshots or static CSS-string assertions. No full cloud suite/new Project/reset or deployment needed for this shell task. Task 359 checks combined behavior with local/backend evidence.

## Acceptance criteria

- [x] approved narrow desktop icon-above-label rail and bottom utilities are implemented with no extra product destinations;
- [x] desktop/mobile use one typed navigation model and one correct interactive account lifetime;
- [x] route/deep-link/search/Working-Live selection, focus/Escape and account teardown remain correct;
- [x] mobile/zoom/short-height controls are reachable, labelled and non-color-dependent;
- [x] theme/resize/refresh causes no child/iframe remount, extra capability/ensure or feature-state reset;
- [x] actual browser, focused/build/fresh gates and implementation docs pass with clean residues.

## Stop / non-goals

Stop at shell navigation. No new global sidebar preference, second sidebar, profile service, page-specific redesign, resource-state inference, auth rewrite or hosted mutation.

## Completion report

```text
Implemented:
Engineering evidence (navigation owner, overlay/state/focus lifetime, token scope):
Research/pins:
Tests and actual screen/state review:
No-extra-request / iframe identity evidence:
Failure/recovery and cleanup:
Docs impact:
Deviations / unchanged behavior:
Debug residues removed / retained with owner / unresolved:
```

## Execution notes — 2026-10-09

Docs impact: frontend/design-system, dashboard AGENTS, docs index and local
reference testing/workflow descriptions. Presentation only; no API/runtime change.
Authoritative path: DashboardLayout supplies Router-owned matching and typed
navigation slots; DashboardShell/SiteHeader own geometry and overlays inside the
existing SessionView identity lifetime. CSS owns responsiveness. One retained
Account popup preserves SignOutButton state; no new persistence or I/O.

Research: installed Base UI 1.8.0 and TanStack React Router 1.170.41; official
Dialog/Menu docs and Base UI 1.8.0 release notes reviewed along with navigation
Link docs and installed MenuPopup finalFocus types. Existing keepMounted,
completion callbacks and explicit finalFocus remain supported. Navigation links
explicitly disable preload; no dependency upgrade.

Browser experiment: compiled SPA on temporary loopback preview, synthetic HTTP
fixtures and existing offline-reference runner; no hosted resources or backend
claims. Question: do responsive geometry, keyboard popup teardown and retained
iframe/Form/account state work in an actual browser? jsdom cannot establish CSS
visibility, viewport bounds or actual frame identity. Owned browser/listeners close
in finally; temporary logs/screenshots are removed after redacted evidence.
First run stopped before browser at sandbox listen EPERM; authorized loopback run
used execution escalation. First browser boundary: Project/source/readiness
rendered, but iframe absent. Fixture used prj- while compiled local configuration
uses project-. Product failed closed correctly. Hypothesis: use exact configured
prefix to admit the owned fixture, without changing product trust. Next experiment:
same browser proof with configured prefix. No timeout change or product fix.


Configured-prefix experiment confirmed: full viewport/theme matrix, real frame
identity, no extra API requests, Form retention and pending sign-out passed.
The remaining assertion incorrectly expected a private unknown-action menu after
an identity outage. Current SessionView hides private rendering on failed identity
inspection, confirmed by its source and browser Connection unavailable state.
Preserved that fail-closed behavior; compiled browser now proves pending closure/
resize plus outage/recovery without replay. Existing inspection-only unit coverage
now mounts the actual DashboardShell presenter to prove retained unknown state.
21 focused app tests passed, alongside earlier full control-panel 201/201,
control-panel typecheck/build, architecture and documentation checks.

Pinned Link source sets aria-current automatically for fuzzy ancestor matching.
Explicit exact/includeSearch:false options prevent Projects appearing current on
Guide or Account while manual Project-family selection remains Router-owned.
Added focused negative assertion. Next browser experiment adds actual Worker
asset CSP, stable popup teardown before screenshots and late-close user focus.
No provider resources; prior listeners/browser closed. Visual evidence is synthetic
and temporary, inspected then removed before final acceptance.


Final candidate browser passed all checks under actual asset CSP, including late
close preserving a focused Security field, Guide navigation/back, full-size app
and direct account/deployment/Live links. Synthetic desktop/mobile light/dark
screens inspected: 80px mark/Projects/Guide rail with bottom Account, visible
selected border and distinct outline; compact mobile header and wrapping long
Project identity. Temporary capture calls and four screenshots removed. CSP string
extracted unchanged into asset-policy.ts so the existing Worker and browser proof
share one policy without pulling Worker global types into tooling. Typecheck passed.

Fresh gate question: does the cleaned final shell integrate with all deterministic
repository owners? New evidence: actual CSP/geometry/lifetime proof and focused
app regression pass; remaining cross-owner acceptance cannot be answered by those
focused tests. Target: local repository only, normal uncached pnpm check including
PostgreSQL/workerd fixtures, no cloud deployment/reset; fixture-owned cleanup and
finally blocks retained. Logs stay temporary outside repository and redacted
results are recorded here before removal. No unowned resources touched.


## Completion — 2026-10-09

Implemented: fixed 5rem icon-above-label desktop rail with V mark/home, Projects
and Guide, bottom 44px Account trigger; compact mobile header and existing Sheet.
One context strip/main/skip target, native document scroll and bounded rail/Sheet
overflow. No new destinations, preference, package or product request.

Engineering evidence: DashboardLayout owns the typed Router definition and exact
matching; presenters receive slots and import no Router/features/network code.
One CSS-responsive Account owner retains popup/action state; route completion
callbacks respect moved focus. A Sheet spanning resize remains one modal until
closed, returning Escape focus to visible home when its trigger is hidden.
SessionView/AccountScope/Query and Working/Live/full-size behavior remain intact.
The shell owns the rail dimension; existing semantic sidebar pairs own colors.

Research/pins: [Base UI Dialog](https://base-ui.com/react/components/dialog),
[Menu](https://base-ui.com/react/components/menu),
[1.8.0 release notes](https://base-ui.com/react/overview/releases/v1-8-0) and
[TanStack navigation](https://tanstack.com/router/latest/docs/guide/navigation)
checked against installed Base UI 1.8.0 / React Router 1.170.41 and pinned Link /
MenuPopup source/types. Explicit exact matching prevents automatic ancestor
aria-current; keepMounted/finalFocus/completion APIs are retained.

Tests and screen/state review: control-panel 201/201; cleaned focused app/Worker
63/63; typecheck/build, architecture/docs checks passed. Final clean compiled
Chromium/reference proof passed light/dark at 1440, 375, 320, 640 reflow and
1024x240 short height, under the unchanged code-owned asset CSP. Keyboard/Escape,
menu bounds, Sheet resize, main/late-close focus, direct Account/deployment/Live/
full-size links, history and dirty creation Form verified. Desktop/mobile synthetic
screens inspected; long Unicode Project names wrap without horizontal overflow.
Fresh full `corepack pnpm check`: **32/32 tasks, zero cached, 1,850 tests passed,
3m23.431s**, including starter-D1 and all static checks.

No-extra-request / iframe identity: exact iframe and Account-trigger DOM handles
and in-frame input survive theme/resize/overlay changes; captured API calls remain
unchanged. No ensure requests; main links disable preload. Browser proves pending
sign-out survives closure/resize, identity outage hides private content and recovers
without replay. Actual-shell unit proves unknown inspection-only closure/reopen;
existing identity-replacement and private-cache tests pass.

Docs impact: updated frontend/design-system, docs index, dashboard AGENTS and
reference workflow/testing descriptions; queue/parent advance to 357. No runtime,
auth, public API, provider or generated-application contract changed.

Deviations: open Sheet persists through resize until explicit dismissal; CSS owns
ordinary visibility, avoiding a breakpoint state mirror. Unknown identity fails
closed as before. No hosted mutation/provider suite was required or executed.

Debug residues: removed temporary screenshot calls, four screenshots and owned
scratch logs after recording redacted evidence. Browser/listeners and test fixtures
closed through existing finally/teardown. Worktree/diff audit contains intentional
product/test/docs changes only; normal generated build/cache outputs remain.
No unresolved owned resources or diagnostic residues.

Concurrent edits to `tasks/_notes.md` appeared during final audit; preserved
unchanged and excluded from this task's implementation/evidence.
