# Task 376 — Refine Account Identity and Appearance Settings

**Status:** Queued. **Priority:** P0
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

- [ ] coherent basic settings with real read-only identity and no invented profile controls;
- [ ] three theme choices are clear, keyboard accessible and use one existing preference/token owner;
- [ ] identity/error/expiry and responsive state lifetimes preserved, including Security regression;
- [ ] no private persistence, extra query, hidden duplicate dashboard or customer-theme coupling;
- [ ] actual mobile/light/dark/long-content views inspected;
- [ ] focused/final validation, implemented docs and residue report complete.

Stop at basic Account/Appearance composition. Report files/reuse, actual state checks and visual comparisons, research applied, gaps/deviations and debug residues.
