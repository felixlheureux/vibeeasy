# Task 352 — VibeEasy Design-System Consolidation Plan

**Type:** Parent Plan — execute one child, never this entire plan as one coding task.
**Status:** Complete — 2026-10-09. Children 353–359 and integrated acceptance passed after Task 302.
**Priority:** P0 presentation prerequisite before the late Task 37 audit and Sentry work.
**Baseline inspected:** `c22dee8c2df12e2b530a88c7d0d4e326aa2cfffe` (298 complete; 299–302 unfinished).
**First executable:** [353](353-editable-semantic-theme-foundation.md), complete. **Next:** [361](361-first-project-flow-and-rendered-design-review.md) under separate parent 360.
**Final acceptance:** [359](359-design-system-accessibility-and-integration-acceptance.md).
**After this workstream:** [361](361-first-project-flow-and-rendered-design-review.md) under [360](360-first-project-experience-plan.md), per the later human request. Do not absorb that new flow/state work into 353–359 or change their current acceptance scope.

## Outcome and human decisions

Consolidate VibeEasy's existing UI into an editable semantic theme and coherent components, then implement the compact icon-above-label rail illustrated by the human's Sentry reference. Do not copy Sentry's colors, brand assets, code, feature inventory or wide secondary sidebar. [docs/design-system.md](../docs/design-system.md) is the approved visual/reuse contract and records what is still planned.

Scope is dashboard plus its existing shared Auth presentation. Customer templates/apps, iframe theme, server authorization, runtime, DB, OAuth protocol and Project-creation semantics are unchanged. No new design framework, Storybook service, theme editor, global UI-state store or CSS-in-JS migration. The actual new Project flow from 299–302 must be preserved, not replaced using an older screenshot or source map.

## Sequence — insert after 302, not before current work

```text
299 → 300 → 301 → 302
→ 353 → 354 → 355 → 356 → 357 → 358 → 359
→ separate first-Project experience 361–368 (parent 360)
→ Task 37 and its release-blocking findings
→ Sentry 111 → 112 → 113
→ existing post-Sentry test-performance work 323–345
```

352 is coordination only. Do not reopen completed 159/180/181/249/265/269 or expand another agent's active task. The human approves replacing the old top-bar/no-sidebar presentation only in this scheduled work; its auth/cache/focus invariants remain. Refresh branch and actual consumers after 302 before editing.

| Child | One outcome | Principal owner |
| --- | --- | --- |
| [353 — Editable semantic theme](353-editable-semantic-theme-foundation.md) | One values file, correct Tailwind/source/Auth-build mapping | `packages/ui` CSS and actual consuming build inputs |
| [354 — Shared primitive coherence](354-shared-ui-variant-and-state-coherence.md) | Consistent token-driven actions/fields/surfaces and accessible states | Existing shared primitive modules and their actual consumers |
| [355 — Local reference](355-local-design-system-reference.md) | Offline, local-only actual-component showcase and color-edit workflow | Explicit local entry outside production route graph |
| [356 — Narrow rail](356-compact-navigation-rail-and-mobile-shell.md) | Fixed compact desktop rail and same-model mobile navigation | Dashboard route-aware layout and shell presenters |
| [357 — Project surfaces](357-project-surfaces-design-system-adoption.md) | Apply shared layout/state treatment to current Project/creation/workspace views | Existing Project/deployment presentation owners |
| [358 — Guide and account surfaces](358-guide-and-account-design-system-adoption.md) | Consistent readable settings/help composition | Existing Account/Appearance/Security and Guide UI |
| [359 — Integrated acceptance](359-design-system-accessibility-and-integration-acceptance.md) | Prove theme editability, layout, accessibility and retained behavior together | Existing local/real browser/build/test owners |

The executable task-size contract applies to each child. Tests/docs supporting one outcome are in scope; a new independently shippable feature/domain is not. If actual post-302 files make a child exceed 1–3 coupled modules/three milestones, split the smallest boundary and update this queue before coding. Do not convert acceptance into a multi-domain repair task.

## Grounded starting points

At the baseline, `packages/ui/style.css` already owns theme/status values and Tailwind mappings; `packages/ui/src/button.tsx` uses a gradient and literal white in its default variant; `StatusBadge` has five semantic tones. `packages/ui` is shared by Auth and dashboard, with generated native Auth CSS/assets and dashboard re-exports. Reuse these owners instead of a second library.

`app/dashboard-layout.tsx` owns route-aware links/account slots; `components/shell/dashboard-shell.tsx`/`site-header.tsx` own the topbar, main, Sheet/Dropdown and route/focus lifecycle. The existing `keepMounted` account dropdown protects pending/unknown sign-out state. Reuse these semantics while replacing arrangement. No new account API/avatar or preview fetch is part of a rail.

The screenshot is a layout reference and contains private account material. Do not commit or reproduce it or its content. Written layout requirements and synthetic fixture data are sufficient.

## Shared locked decisions

- Fixed 5rem (~80px) desktop rail, icons above visible labels, V mark at top, small utility/profile icons near bottom with >=44px interactive target. Projects/Guide use actual destinations; no placeholder modules. No hover expansion, resize or persistent sidebar preference.
- Mobile uses existing accessible Sheet behavior from the same typed route/label/icon data. Context and Project tabs remain in content, no second permanent rail. Keep main/skip link, route/escape focus, account replacement and long/short viewport usability.
- Theme values move to `packages/ui/theme.css`; `style.css` remains the Tailwind mapping/build owner. Preserve semantic names, complete light/dark pairs and the human's ability to edit colors without TSX changes. Neutral existing palette, no Sentry-purple copy. Brand assets remain owned separately.
- Ordinary primary uses semantic background/foreground, not an always-on gradient. Optional brand treatment is explicit only if actually used. Status colors/meaning remain independent from brand and feature-owned readiness truth.
- Existing Inter/Lucide/React/Tailwind/shadcn Base UI/CVA, Form/Query/Router and theme ownership stay. No incidental dependency upgrades or blanket preset regeneration.
- Component extraction requires actual shared semantics/consumers. Use composition/static variants, preserve accurate DOM props/ref/ARIA/handler behavior. Contextual utility classes are allowed; no style-prop ban or wrapper-per-div.
- No hidden changes to Form/schema validation, unknown outcomes, polling, target selection, auth/preview cookies, CSP, iframe remount, resource access or new mutations.
- Customer templates/artifacts/DB/source and their theme are not updated. A dashboard palette change must not recolor or remount an application frame.

## Documentation ownership and drift control

The new design-system contract distinguishes current versus approved behavior. During implementation, each child updates the exact current descriptions it changes:

| Change | Documentation owner |
| --- | --- |
| Token file and human color editing | `docs/design-system.md`, `packages/ui/README.md`; CSS/source comments |
| Shared primitives / Auth compilation | `docs/control-panel-frontend.md`, existing Auth build guidance when affected |
| Rail/mobile/focus composition | `apps/control-panel/AGENTS.md`, frontend layout section |
| Width/state/layout patterns | Design-system and frontend UI sections; no duplicated component API manual |
| Local reference command and exclusion | `docs/local-development.md`, design-system and applicable testing guidance |
| Final proof scope | `docs/testing.md`, 359 completion evidence and current queue |

Do not rewrite a future layout as already deployed. Do not blanket-replace historical references to Vega/topbar or remove their test evidence. New default component contract supersedes styling only when implemented. Existing general customization rules allowing contextual classes remain in force.

## Research / rule → owner → proof

Use current primary references listed in the design-system doc; verify installed lockfile pins. Research only task-relevant semantics: Tailwind `@theme inline`/source scanning, React state/composition, Base UI render/focus and compiled CSP, not a broad new UI-stack evaluation.

Semantic tokens -> actual shared CSS -> compiled/read-back and alternate-palette proof. Accessible primitives -> original Base UI/DOM owner -> focused user interaction and real visual review. Rail -> Router-owned navigation/presenter -> deep-link/mobile/focus and no extra request proof. Application state -> original feature -> existing failure/account/iframe tests. Pure styling does not require a new DB/provider synchronization model.

## Debugging, verification and residue policy

Read `docs/debugging.md`. Inner loop is the selected component/route regression and real local page where relevant; full commands are completion obligations, not every-patch steps. Preserve existing meaningful tests and thresholds; update expectations only for deliberately changed layout/primary treatment, not to suppress behavior defects.

Use synthetic offline reference for colors/states, actual compiled dashboard/Auth for CSS/interaction/CSP, and existing backend-backed local journeys where semantic integration needs them. No blanket full cloud suite or physical replacement loop for this presentation work. Task 359 assesses narrow deployment-only proof if an actual gap remains; do not claim mocks prove hosted behavior. No deployment or CI trigger/cache policy change is authorized by task authoring.

Before final proof remove temporary CSS overrides, probes, test-only auth shortcuts, screenshot/private traces, scratch pages and owned local listeners. The intentional reference page stays local-only by built-artifact exclusion, not by being undiscoverable. Final acceptance runs on clean intended source.

## Parent acceptance / stop condition

Close only after the children pass: editing one values file updates both real UI consumers, compact navigation matches the approved arrangement, every existing post-302 workflow/negative state remains accessible, production excludes the reference, and documentation/current code agree. Record actual limitations, no invented visual/provider pass. The separately scheduled 360 first-Project work follows 359; final API/Sentry/test-performance queues retain their relative order.

## Completion report

```text
Children/revisions and actual consumer inventory:
Theme editing and compiled Auth/dashboard evidence:
Component/state ownership and removed duplicates:
Desktop/mobile navigation and focus:
Retained Project/Guide/Account behavior:
Accessibility/contrast/zoom and visual review:
Reference production exclusion:
Focused / complete / hosted-not-run evidence:
Docs/queue changes:
Debug residues removed / retained with owner / unresolved:
Remaining narrow follow-ups:
```

## Final workstream evidence

Children 353–358 delivered the canonical editable theme/shared primitives, local
reference, compact rail/mobile shell and actual Project/Account/Guide adoption.
[Task 359](359-design-system-accessibility-and-integration-acceptance.md) records
combined acceptance and small owner corrections for contrast, retained Account
Escape focus and semantic link composition. Reversible primary/sidebar edits
passed both compiled consumers; the intended palette is restored. Compiled
accessibility/lifetime/reference-exclusion proof, actual local backend journeys
and fresh uncached gate (32/32 tasks, 1,850 tests) passed. Owned debug captures,
probes, listeners and fixtures were cleaned; no deployment/cloud reset occurred.
The separate first-Project work begins at 361; it was not implemented here.
