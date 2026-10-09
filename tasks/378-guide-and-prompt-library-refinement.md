# Task 378 — Refine the Guide and Prompt Library

**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 368, 370; ordered after 377. **Successor:** [379](379-human-authentication-view-refinement.md).

## Task-size gate / goal

One outcome: a concise, goal-oriented Guide that makes existing connection help and useful prompts easy to find. Three milestones in the Guide composition. Do not rebuild 366's Project setup, add a help search/CMS or turn the page into a second onboarding funnel.

## Context and exact starting paths

Read dashboard-view-design help target, frontend Guide/copy contract, first-project-experience and completed 366. Inspect `apps/control-panel/src/features/getting-started/{guide,guides,getting-started,copy-block,project-prompt}.tsx/ts`, current ProjectAgentSetup presenters and `guide.test.tsx`, plus `/guide` route/hash validation. Current Start/Build/Live/Help anchors, recipe data, official provider sources and prompt builder are the sources to reuse.

## Engineering preflight / locked scope

A/B: one recipe/provider registry and one copy implementation; reuse native disclosures and existing section/header recipes. C: selection/copy is local React state with account/Project lifetime; hash navigation remains Router-owned. D: prompt/name/idea are untrusted text and existing scoped memory remains private; no provider URL injection or logging. E: changing any provider menu/eligibility claim requires current official source verification and review date; styling alone does not warrant a new integration research project. F: no provider polling/search service/storage preference/new env. G: anchors -> navigation tests; copy -> literal output/failure tests; setup -> 366 regressions; actual layout -> local browser.

Desired top: Guide, one short purpose sentence and compact jump links to existing sections. Favor concise goal names over repeated generic headings; keep current anchor IDs/bookmarks. Show commonly useful recipes as scannable titles with brief descriptions and a clear disclosure/copy action. Keep detailed provider instructions in the single shared connection presenter. Help sections remain short and readable; no repetitive tall card grid of full prompts or permanent second sidebar.

## Milestones

### 1 — Organize goals and reading hierarchy

Use current categories and content, grouping connect/continue/review/share/troubleshoot without changing actual product actions. Keep creation-first and Working/private versus Live/public meaning. Give important next steps clear visual priority; do not hide required conditions inside optional disclosure. Preserve all existing recipes/help answers and source attribution; copy revisions have an explicit semantic map. No fake examples that imply unavailable product features.

**Gate:** all existing anchors, recipe identities and navigational destinations remain reachable, including deep-link/history behavior.

### 2 — Refine prompt and connection presentation

Use the existing safe CopyBlock and shared provider controls. Distinguish generic Guide placeholders from exact-Project prompts; never read a last Project globally to fill a generic prompt. Copying/opening/Already connected never records authorization or development. Clipboard failure leaves readable selectable text and announced fallback. Expand only chosen setup detail, preserve current source/availability notices, and avoid nested interactive elements in disclosure headers. Do not reimplement provider selection or create a new store.

**Gate:** repeated copy/denied clipboard/long prompt/account teardown and ProjectAgentSetup reuse tests pass; no extra API/provider request.

### 3 — Rendered navigation review and evidence

Inspect Guide initial, deep-linked, expanded help/provider and copy-failure states on desktop/mobile/light/dark. Verify reading width, target sizes, focus/scroll, and absence of overwhelming repeated content. Run selected Guide/setup tests and affected type/build/final checks; update current help presentation docs, leaving installed-provider acceptance independent. Clean scratch captures/temporary UI.

## Verification / exclusions

Focused start: `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/getting-started/guide.test.tsx` plus actual 366 setup/copy/prompt tests. Native disclosure and Router links are sufficient; no new library or browser tour. No external provider installation, new auth scope, CMS, analytics, request caching or generated-app code changes. Current official steps are not silently rewritten from memory.

## Acceptance / stop / report

- [ ] existing help/recipe content is discoverable through clear goals and preserved anchors;
- [ ] one provider registry, setup presenter and copy path serve the Guide and Project use cases;
- [ ] prompts remain correctly generic/exact and privacy/account boundaries hold;
- [ ] copy errors, long content, keyboard/mobile/theme states are actually reviewed;
- [ ] no false connection claims, new provider requests or help framework;
- [ ] focused/final proof, docs and residue status recorded.

Stop at Guide composition. Report retained content/anchors, reused owners, researched claims actually changed, real tests/visual comparisons and limitations, deviations and debug residues.
