# Task 372 — Refine the Working/Live Workspace and Retire Redundant Full-Size Navigation

**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** completed 368 and 370; ordered after 371.
**Successor:** [373](373-deployments-overview-and-history-refinement.md).

## Task-size gate / goal

One outcome: the canonical Project overview is the useful app-first workspace, without the human-rejected Open full size detour. At most three milestones in the existing Project presentation/route boundary. This is not a preview/runtime rewrite, browser fullscreen feature, device emulator or new navigation framework. Stop and split a separately necessary runtime defect before implementation.

## Why now and explicit product decision

The human likes the creation experience and wants the remaining views to have the same care. They explicitly said the Open full size button does nothing useful and must be removed. **Remove it, do not repair, rename or replace it with Expand, Fullscreen, an icon-only equivalent, a popup or an external Working URL.** This is a deliberate UI-feature retirement, not a reason to lower coverage for retained preview behavior. No diagnosis of the reported click failure is assumed; the chosen outcome is removal.

This scoped decision supersedes old full-size preservation language in design/onboarding tasks only when this child is implemented. Preserve 367–368's completed or in-flight evidence; do not expand 368 into this change. The current normal overview, first-use help, private preview and Live open/copy remain supported.

## Required context / exact starting map

Read root/dashboard AGENTS, current task template, design-system, dashboard-view-design, frontend preview/state ownership and debugging.md. Inspect:

```text
apps/control-panel/src/features/projects/components/working-app.tsx
  WorkingApp({projectId, fullSize=false}), conditional full-size header/help and Link
apps/control-panel/src/routes/_dashboard.projects.$projectId.app.tsx
  existing redundant full-size route; inspect the actual current file
apps/control-panel/src/routes/_dashboard.projects.$projectId.index.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/control-panel/src/features/deployments/components/live-app.tsx
apps/control-panel/src/features/projects/overview.test.tsx
apps/control-panel/scripts/project-surfaces-browser.ts
apps/control-panel/scripts/dashboard-shell-browser.ts
```

Search active source/tests/docs for `Open full size`, `Back to your app`, `fullSize` and exact `/projects/$projectId/app` and concrete URL equivalents. Check route-aware breadcrumbs/matches, generated route manifest ownership and any current BFF CSP/path allowlists. Do not confuse this dashboard path with actual generated application origins or platform preview APIs. No broad search-and-replace of `app` or `full`.

At reviewed `1210989ececa52faa6aecb408433fee8d9ddd127`, WorkingApp renders the Link as a child of PreviewOpen, changes heading/help through `fullSize`, and otherwise uses the same viewer. The canonical overview must retain agentHelp after that branch is removed. Inspect newer code before deleting; shared PreviewOpen children/slots may have independent consumers.

## Engineering-quality gate A–G

**A/B — Authority/reuse:** authorized Project route/selection, WorkingApp/LiveApp and PreviewOpen remain their current owners. Use `contentVariants`, `SectionHeader` and semantic tokens, not a second workspace. One legacy URL alias is enough; no migration framework or public API change.

**C — State/lifecycle:** same-Project theme/resize/help/background inspection must not replace a loaded frame, discard app input, reset transient handoff or change Working/Live selection. Genuine route/account/Project transitions still discard capabilities. Retire the separate full-size rendering branch; old bookmarks resolve before mounting a viewer. Back must not bounce through an alias loop. No duplicated hidden iframe to preserve state artificially.

**D — Trust:** Working remains warm-only and private; no signed URL in visible links, clipboard/storage/logs, no browser fullscreen permission, no new tab to a raw preview URL. Bridge hints remain untrusted presentation. Live public URL comes only from confirmed current release. The legacy alias remains under the existing session/Project authorization, not a bypass or data oracle.

**E — External behavior:** use the installed TanStack Router's typed redirect/navigation and manifest generation. Verify React component identity and actual link semantics. An earlier source/render defect is not grounds for a provider or dependency upgrade.

**F — Constants:** no new polling/readiness timing, automatic ensure, preloading, viewport preference or capability setting. Space comes from existing responsive layout, not a new fullscreen state.

**G — Rule → owner → proof:** retired action -> WorkingApp -> no control/equivalent in rendered DOM; legacy bookmark -> typed private route -> canonical replacement and safe denial; retained preview -> PreviewOpen -> actual frame/document sentinel and no-extra-request checks; Live -> productionQuery -> current-only open/copy; visual hierarchy -> inspected local states.

## Locked implementation and preserved behavior

Remove the Open full size action and its full-size-only return link, conditional headers/copy/props/imports once unused. **The ordinary overview must use the available workspace width directly** and retain its working privacy/context without requiring a second view. Keep one compact identity/context header, existing Working · Private / Live · Public navigation and a slim status/action strip. Remove redundant headings rather than privacy information.

Convert the existing `/projects/:projectId/app` dashboard route into a minimal typed **history-replacing alias to `/projects/:projectId?app=working`** beneath the existing authenticated/authorized Project boundary. It must not mount WorkingApp or mint a preview capability before the canonical route. Keep current malformed/forbidden/missing-Project handling. Strip obsolete/unvalidated selector state using the normal Router schema; no arbitrary return URL. The alias is compatibility for existing bookmarks only, never advertised by a new control. Regenerate route metadata with its normal tool if required; no manual fabricated route manifest.

Do not remove the generated app, preview origin/route, CSP isolation, source map/HMR bridge, production open/copy, or normal navigation. Do not edit an applied migration or deployment path. A legacy route alias may legitimately remain in a route allowlist; document its narrow purpose rather than deleting all `/app` strings.

The approved first-development setup remains primary for not-started Projects and accessible thereafter. Refine returning states only where 370 finds a gap. No restyling of the approved creation flow or new product actions.

## Implementation milestones

### 1 — Retire the detour and consolidate the canonical canvas

Map active producers/consumers of the full-size action and props. Remove the action and dead view-only logic, preserve the normal overview's stage/help, and install the minimal authorized canonical alias. Do not remove a generic PreviewOpen child slot if still used; do remove it if the final meaningful consumer is gone and tests prove no independent contract.

Organize current overview/header/status/actions through stable composition and semantic classes. Navigation remains links, not forced button semantics. Check parent plus feature headings together and preserve Working/Live URL selection on refresh/history. Do not add reads on link hover.

**Gate:** no Open full size/renamed equivalent appears; legacy URL lands on the canonical Working overview without a second viewer, extra ensure or back loop. Normal, missing, forbidden, archived and unauthenticated routes follow current policy.

### 2 — Make retained runtime and release states useful

Resting/starting/error states show one honest explanation and existing next action. Never call a sleeping Project new or label a request/bridge hint Ready without authority. A loaded app stays visible during HMR/update/reconnect with nonblocking feedback. Live makes the confirmed address and existing open/copy easy to use; next failed/pending release remains subordinate. No current release means an intentional unpublished state with no guessed link. Unknown inspection is different from no release.

**Gate:** all retained state branches pass; helper expansion, resizing/theme and same-scope refresh keep the actual frame and cause no new provider/wake/capability request.

### 3 — Migrate proof, inspect final views and reconcile docs

Move useful assertions from former full-size journeys into canonical overview tests: privacy, authorized context, same-frame state, HMR/status, long names, mobile reflow and Live gating remain. Retire only action/dedicated-view assertions that prove the deliberately removed feature. Add compact alias/no-control regressions; do not keep an obsolete test by inventing another full-size control.

Inspect ready/resting/failed Working, current/unpublished/next-failed Live and first-use regressions on desktop/mobile/light/dark. Review the usable canvas at short viewport heights as well as wide screens. Remove diagnostic CSS/probes, rerun focused regression on the clean candidate, then final applicable checks. Update active frontend, design-system, dashboard-view-design, first-project-experience, local browser instructions and reference fixtures wherever they still prescribe the retired action. Historical completed tasks remain unchanged; record supersession rather than rewriting evidence.

## Scope and open choices

Expected: WorkingApp, redundant route alias, overview presentation and focused route/browser tests. Small shared-layout/PreviewOpen presentation or unused-slot cleanup is allowed only for this outcome. Exact helper names, spacing and header placement can follow 370 and current code. Do not change runtime/capability lifecycle, API contracts, provider configuration, BFF authorization, theme identity or other views. If the core diff spreads beyond the template's 1–3 coupled boundaries or ~8–10 substantive files, split the independent part before coding.

## Verification ladder

Start with actual current selectors, including:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/projects/overview.test.tsx src/features/deployments/deployments.test.tsx
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Use existing selected local browser scripts for frame/URL/keyboard proof; inspect their real commands first. Final gates are completion obligations, not every-edit steps. No hosted release/physical-reset loop for this change. Any genuinely changed deployed-only boundary must be named and proved narrowly through the existing authorized workflow; otherwise report cloud not run.

## Acceptance criteria

- [ ] Open full size and any equivalent entry control are removed, including view-only return/props/unused presentation;
- [ ] old `/projects/:projectId/app` bookmarks replace to authorized canonical Working with no duplicate viewer, wake, leaked capability or back loop;
- [ ] canonical app-first workspace uses available space and retains privacy/version/context clearly;
- [ ] first-use setup, transient handoff, real frame lifetime and legitimate account/route teardown remain;
- [ ] runtime/unknown/current-versus-next Live states and existing public open/copy are unchanged in meaning;
- [ ] retained assertions are migrated, retired-feature checks classified, actual views inspected and active docs reconciled;
- [ ] clean focused/affected/final evidence and residue status are reported.

## Stop condition / completion report

Stop at the canonical workspace and retired detour. No replacement fullscreen mechanism or generalized routing migration.

```text
Implemented owners and old-action/route inventory:
Engineering evidence (authorized alias, frame identity, state and trust):
Research/pinned Router behavior:
Retained / migrated / removed-with-feature assertions:
Canonical and legacy navigation / no-extra-effect proof:
Actual desktop/mobile/theme/state visual comparisons:
Focused / affected / fresh checks and unexecuted hosted boundaries:
Docs impact:
Deviations / narrow follow-ups:
Debug residues: removed / retained with reason and owner / unresolved:
```
