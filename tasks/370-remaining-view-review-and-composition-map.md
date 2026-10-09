# Task 370 — Remaining-View Review and Composition Map

**Type:** Bounded review; no product implementation.
**Status:** Queued after completed 368. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Successor:** [371](371-project-library-view-refinement.md).

## Task-size gate / goal

Produce one complete route/state disposition and reusable composition map anchored to the approved creation screen. Two review milestones only. Reuse existing 361/368 evidence where its effective inputs are unchanged; do not restart the whole UX research process. No new app, UI framework, backend fixture platform or implementation disguised as audit.

## Context and starting map

Read current root/dashboard AGENTS, task-authoring/TEMPLATE, design-system and [dashboard-view-design](../docs/dashboard-view-design.md). Inspect current `apps/control-panel/src/routes/`, `app/dashboard-layout.tsx`, `components/shell/content.tsx`, `features/project-creation/`, `features/projects/`, `features/deployments/`, `features/account/`, `features/getting-started/`, public/session fallbacks, `apps/auth/src/presentation.tsx` and their tests. Read 361/368 completion records before launching anything. No provider internals are needed for a visual inventory.

## Engineering-quality gate

A/B: actual routes and composed feature screens, not a parallel mock dashboard, own inventory. Reuse the local reference and existing controlled browser fixtures. C: record state owners and what must survive refresh/resize; no runtime mutations. D: synthetic identity/content only, no signed preview URLs/passwords in captures. E: distinguish rendered observation, source-only risk and design judgment; current docs do not prove current pixels. F: change no operational configuration. G: route -> composition owner -> behavior test -> view states -> child disposition.

The Open full size action is explicitly unwanted. Classify it and its dedicated presentation as retired by 372, with retained behavior migrated to canonical overview and a minimal private old-URL alias. Do not spend this review researching how to implement fullscreen or require the human to reconfirm removal. A reported useless action is not proof of a specific click-handler root cause.

## Milestone 1 — Delta inventory and real reference

Open the actual completed creation steps and note reusable heading/surface/action/spacing decisions, not every utility class. Enumerate all current human routes including dynamic detail, legacy full-size route and public consent/failure screens; include menus and existing dialog/empty/error states. Mark each as covered by 371–381, preserve with evidence, retired by 372 with compatibility proof, or genuine unscoped feature requiring separate approval. No route silently disappears under all other views.

Reuse prior screenshots only with recorded same effective source/style inputs. Inspect missing/changed representative states locally on desktop/mobile/light/dark. Record revision, fixture versus real backend, command and capture location. No browser available -> rendered work is pending, not passed. No cloud Projects/deployment just to take screenshots.

**Validate:** each issue has an exact owner and evidence; a compact Account page is not defective merely because it has little data. Current no-op controls receive explicit disposition, not ornamental replacements.

## Milestone 2 — Freeze composition decisions and proof mapping

Record one per-view table: observation -> proposed hierarchy -> existing primitives -> retained controls/data -> focused test/visual proof. Use the target doc; do not substitute a new brand. Collections, workspaces and settings/help differ while sharing quality. Specify longest-content, pending and unknown treatments, not only ideal data.

Identify genuinely shared patterns already in `content.tsx` and shared UI. Propose only a minimal static variant or composed component needed by two real callers; implementation belongs to the first relevant child. Refresh stale paths in queued children without changing scope or another agent's active work. Satisfactory surfaces may be preserved with documented evidence rather than forced churn. Confirm 372 preserves useful privacy/frame/route assertions formerly attached to the removed view.

## Scope / failure / verification

Expected changes: this review record, narrowly corrected queued starting paths, target documentation where evidence clarifies a non-product choice. No product source, tests or completed acceptance changes. Reuse approved primary research; add official evidence only for an unresolved decision. No conversion claims or fabricated user testing.

Run applicable documentation/link validation and diff review. View inspection is separate evidence, not a full-test request. Clean owned listeners/captures and retain only bounded synthetic or private references.

## Acceptance criteria

- [ ] every platform-facing route and important state has an explicit disposition, including retired full-size navigation;
- [ ] the actual creation reference was opened and valid prior evidence reused;
- [ ] rendered defects, source risks and design judgments are labelled accurately;
- [ ] every later child has concrete layout/reuse and retained-behavior proof requirements;
- [ ] no new feature, fullscreen replacement or architecture is smuggled into the map;
- [ ] documentation checks and residue status are reported honestly.

## Stop / completion report

Stop at the map. Report revision/captures, route table, preserved/retired screens, specific improvements, reusable owners, focused prerequisites/blockers, checks and `Debug residues: removed / retained (owner/reason) / unresolved`. No redesign implementation is claimed here.
