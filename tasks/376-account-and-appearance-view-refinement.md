# Task 376 — Refine Account Identity and Appearance Settings

**Status:** Complete 2026-10-10. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 368, 370; ordered after 375. **Successor:** [377](377-security-settings-view-refinement.md).

## Task-size gate / goal

One outcome: a consistent basic-settings composition for the existing read-only identity and theme preference. Three milestones in the shared settings layout and its two simple consumers. Security behavior remains in 377; no profile service or global settings framework. Split before coding if a new independent feature appears necessary.

## Context / current map

Read dashboard-view-design settings target, design-system theme ownership and frontend Account/privacy rules. Inspect `apps/control-panel/src/features/account/{settings-layout,account-page}.tsx`, its API/query tests, `components/shell/theme-choice.tsx`, current Appearance route, `lib` theme/provider owner and shared `content.tsx`. Email is currently read-only; `next-themes` owns Light/Dark/System in the permitted non-sensitive preference. No display name/avatar/role/plan/device data is available to invent.

## Engineering preflight / decisions

A/B: existing settings navigation + Account query + ThemeChoice remain authority. C: theme and responsive changes cannot remount route content/security form or reset menus; identity replacement still clears private data. D: email stays in scoped cache/visible setting, not URL/storage/screenshot telemetry. E: verify native radio and installed next-themes behavior, not another theme library. F: no new storage key, preference endpoint, theme palette or runtime setting. G: read-only data -> authorized query tests; preference -> actual theme/system/cross-tab tests; composition -> screen/focus proof.

Retain Account/Security/Appearance destinations with selected non-color cues. Use a bounded header and purposeful settings surface; don't force a mostly empty two-column dashboard. Email becomes a clear labelled fact, not a disabled input with a pretend Save button. Appearance shows three accessible native-radio tiles, with a small restrained schematic/icon and explanatory text. Light/Dark previews use existing semantic token ownership; no separate hardcoded palette or nested ThemeProvider. System is the selected preference following the device, not an invented third permanent theme.

## Milestone 1 — Basic settings hierarchy

Use 370's observations to adjust local navigation/heading and align explanatory text/setting content at desktop, stacking on phone. Preserve stable route outlet and keys. Simplify duplicate headings but keep accessible names. Account loading/expired/error/known-data states remain distinct and concise; no additional PII query just for the header/avatar.

**Gate:** all three routes remain accessible; unrelated account/theme layout change does not reset a mounted Security form or weaken SessionView.

## Milestone 2 — Clear theme selection

Make Light/Dark/System choices visually understandable with native single-selection controls and explicit text/selected/focus cues. Use one current theme owner; map full static classes and scalable layout. Small illustrative miniatures are decorative and must neither fetch images nor instantiate hidden live dashboard trees. Avoid adding token values unless an existing semantic role genuinely cannot express the illustration; any necessary role has the one theme file owner and both appearances. No Save step or fake preview mode before applying the current preference.

**Gate:** keyboard selection, system changes, refresh/cross-tab persistence and CSP remain as currently supported; only the allowed appearance preference persists.

## Milestone 3 — Rendered and private-state regression

Inspect long email, missing/error data, all preference selections, phone/desktop and light/dark. Confirm hidden controls aren't tabbable, focus stays visible and the page remains intentionally compact. Run current Account/Appearance/app tests, affected types/builds and final required gate. Shared layout changes require the existing Security route regression, not implementation of 377. Update exact docs and clean evidence artifacts.

## Scope / verification

Expected: settings-layout, account-page, theme-choice and focused existing tests. Shared static layout treatment only with actual repeated semantics. Do not change account API, auth topology, email editability, privacy, storage policy, provider logos or customer app theme. Current tests are located from route/component imports rather than inventing a new test tier. `corepack pnpm --filter @vibeeasy/control-panel typecheck`, build and final root check follow focused tests and actual local review; no cloud login/reset for radio styling.

## Acceptance / stop / report

- [x] coherent basic settings with real read-only identity and no invented profile controls;
- [x] three theme choices are clear, keyboard accessible and use one existing preference/token owner;
- [x] identity/error/expiry and responsive state lifetimes preserved, including Security regression;
- [x] no private persistence, extra query, hidden duplicate dashboard or customer-theme coupling;
- [x] actual mobile/light/dark/long-content views inspected;
- [x] focused/final validation, implemented docs and residue report complete.

Stop at basic Account/Appearance composition. Report files/reuse, actual state checks and visual comparisons, research applied, gaps/deviations and debug residues.


## Implementation checkpoint — 2026-10-10

Authoritative path: existing private Account route -> scoped accountQuery ->
canonical email decoder; existing App ThemeProvider -> next-themes 0.4.6 ->
native ThemeChoice radios. Account/SessionView remains private-state authority;
next-themes retains the single allowed appearance preference and system/storage
listeners. No mutation, API, provider access, race/retry policy or operational
bound changes. Router outlet and mounted form identity remain stable under CSS
resize/theme changes. Email remains untrusted validated private data, rendered
as text only. No additional query or private persistence.

Docs impact: control-panel-frontend.md, dashboard-view-design.md, design-system.md,
testing.md and docs index, plus task/parent/queue evidence.
Research: checked installed 0.4.6 package/source and upstream next-themes README
(https://github.com/pacocoursey/next-themes#usetheme): current theme/setTheme,
system media and storage listeners match the existing CSR/inert-script provider.
No new dependency mechanism, palette or provider guarantee. Icons reuse Lucide;
no preview subtree or nested ThemeProvider. Existing theme.css owns all colors.

Browser checkpoint: question is whether compact radio tiles, long read-only
identity and wrapping settings links remain clear in actual compiled CSS/CSP.
Focused Account/Security tests passed 33/33; DOM tests cannot prove viewport
geometry, native arrow keys or actual cross-tab storage events. Owned ephemeral
Vite preview/Chromium use synthetic public fixtures only, widths 1440/375/320/640
and light/dark. Capture the existing compiled baseline before rebuilding, then
inspect final screenshots, selection/loading/error/missing/expiry and reuse the
existing appearance journey. Sandbox listener returned EPERM; host loopback
execution is requested. Browser/server close in finally; temporary runner,
screenshots and logs will be removed after bounded evidence is recorded.
Required affected type/build and fresh full gate follow cleaned focused proof;
no cloud/reset/deploy or backend mutation is required or claimed.

First final-browser failure: all layout and native appearance/cross-tab/Security
checks passed; the temporary expired-session fixture returned a noncanonical
identity JSON and correctly produced Connection unavailable instead of sign-in.
Last good boundary: Account 401 invalidated identity. First bad: synthetic
identity response shape. Hypothesis: represent anonymous identity using the
existing HTTP 401 boundary, as unit fixtures do. Correct only that temporary
fixture; repeat the scoped browser matrix unchanged. No product change or timeout
increase. Initial typecheck also caught an unguarded closeAllConnections call
in the temporary runner; use the existing server-type guard and remove runner
before final typecheck. Dashboard production build passed.


Rendered result: corrected final browser matrix passed all four widths in both
appearances under the real dashboard asset CSP. Inspected before/after 1440px
light Account and 375px dark Appearance, final 375px long Email, 1440px Light/
System tiles, keyboard-focused Dark selection and loading/error/missing/expired
screens. Account separates context from a labelled fact; Appearance moves from
three terse buttons to small explanatory icon/radio tiles, with visible checked
and focus cues. No clipping or horizontal page overflow at 320/640px. The existing
native appearance journey passed immediate effect, Space, refresh, system media
changes, cross-tab synchronization and Security form/focus retention on resize;
additional ArrowRight moved both native selection and focus. Calls were GET-only;
no extra private identity data, images, API write or provider work. No real backend
login, hosted publication or full cloud suite claimed. Shared local/hosted journey
retains this Security regression permanently; synthetic runner is removed.

Retained proofs: private account scope/cancellation/expiry/delayed replacement,
read retry, native theme persistence and Security validation/single-submit/unknown
outcomes. Added missing/malformed account-data and mounted-form/theme regression.
Migrated copy: Email section heading -> Sign-in identity, retaining explicit Email
fact; explanatory Theme text and per-choice descriptions. Retired functionality
or tests: none. Existing content/panel/SectionHeader, Router outlet, Button,
Skeleton and Lucide/next-themes owners reused; no new shared abstraction or token.

Final gate checkpoint: browser passed and dashboard build succeeded. Remove exact
owned temporary runner/screenshots/logs, audit diff and rerun focused tests plus
affected typecheck. Then corepack pnpm check --force certifies the complete graph,
which focused checks cannot prove. Local PostgreSQL/workerd fixtures use standard
owned teardown; no cloud operation, image build or destructive reset. Acceptance
is still pending until results below are recorded. First temporary-runner type
error and expired-response fixture failure are resolved without product changes.


## Final acceptance and cleanup

Clean focused Account/app/Security tests passed **33/33**; affected dashboard
**typecheck/build** and docs checks passed. Fresh `corepack pnpm check --force`
passed **32/32 tasks, zero cached**, in **3m7.321s**; dashboard **280/280** tests
passed. Standard nonfatal bundler/local-binding warnings remain. No gate failure,
coverage waiver, retry or timeout change. Effective candidate: repository
`6e518020eebbc30708e08fc0d7137877cac3826b` plus this intentional task diff.
The compiled local before/after review and native/system/cross-tab browser proof
are recorded above; no deployment or real-cloud/provider acceptance was required
or executed for this presentation-only scope.

Docs impact: updated control-panel-frontend.md, dashboard-view-design.md,
design-system.md, testing.md and docs/README.md for implemented labelled identity,
radio composition and retained state/browser coverage; task/parent/queue advance
to **377**. No customer application, auth transport, schema, account API,
Security behavior, storage owner or theme tokens changed.

Debug residues: removed the exact owned temporary task-376-review.ts runner,
synthetic PNG captures and task-376 build/type/focused/full-gate logs after
preserving bounded results. Owned Chromium contexts/browser and ephemeral
loopback Vite server closed in finally on success/failure. Final Docker inventory
retains only pre-existing shared vibeeasy-postgres, left untouched. Normal ignored
build outputs/tooling caches remain tooling-owned. Tracked/untracked diff contains
only intentional product/test/docs changes; no debug route/probe, bypass,
credential, screenshot or unresolved owned resource. No unrelated task started.
