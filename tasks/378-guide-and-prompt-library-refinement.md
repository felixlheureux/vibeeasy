# Task 378 — Refine the Guide and Prompt Library

**Status:** Complete 2026-10-10. **Priority:** P0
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

- [x] existing help/recipe content is discoverable through clear goals and preserved anchors;
- [x] one provider registry, setup presenter and copy path serve the Guide and Project use cases;
- [x] prompts remain correctly generic/exact and privacy/account boundaries hold;
- [x] copy errors, long content, keyboard/mobile/theme states are actually reviewed;
- [x] no false connection claims, new provider requests or help framework;
- [x] focused/final proof, docs and residue status recorded.

Stop at Guide composition. Report retained content/anchors, reused owners, researched claims actually changed, real tests/visual comparisons and limitations, deviations and debug residues.

## Implementation checkpoint — 2026-10-10

Docs impact: control-panel-frontend.md, dashboard-view-design.md, design-system.md,
testing.md and current documentation/queue status. Authority is the existing Guide,
guides.ts registry, shared SetupDetails/AssistantChoices/AssistantInstructions and
CopyBlock. Router owns unchanged anchors; React owns disclosure/selection/copy.
No backend mutation, atomicity or provider retry change. Prompt text stays literal
untrusted display/copy data; exact Project prompts retain their separate authorized
owner. No storage, runtime bound, dependency, provider instruction or eligibility
claim changes; no external behavior implemented from memory.

The initial focused experiment found harness-only failures: nested title lookup
also matched expanded CopyBlock titles, multiline text normalization mismatched
literal prompt, and jsdom cannot implement Router scrollIntoView. Restrict lookup
to actual summary ancestors, preserve literal prompt comparison and provide a
restored jsdom scrolling stub; real scroll remains Chromium-owned. No product
navigation fix or timeout change. Tooling typecheck caught an unsupported Playwright
removeExposedFunction call; register one bounded copy observer per Page instead.

Browser checkpoint: prove actual compiled Guide hierarchy, native keyboard focus,
legacy section scroll/history/reload, collapsed recipe descriptions, denied/repeated
copy, selected official provider detail and all help answers at 1440/375/320/640px
in light/dark. DOM tests cannot prove CSS/reflow/scroll. Use ephemeral host-loopback
Vite preview with actual asset CSP and Chromium, synthetic identity only, rejecting
provider/product API access except identity. Close exact owned browser/listener in
finally; inspect selected synthetic captures and remove runner/captures/logs.
Compare 370's existing initial/expanded Guide record with the final composition.
No deployment, provider installation or hosted journey is needed for this task.

Focused Guide/setup/shell regression passed 32/32. Browser harness first exposed
esbuild's __name injection inside an evaluated clipboard fake; reuse the existing
setup-browser mechanism (unavailable clipboard, then native granted clipboard)
instead of injecting functions. Same generic prompt appears in two recipes;
assert literal text within the chosen CopyBlock, retaining both recipe identities.
These are harness corrections, not product semantics.

Actual browser failure: at /guide#build reload on 375px, canonical hash and mounted
heading were correct but heading viewport ratio stayed zero for the existing 5s
assertion bound. Click navigation had passed. Pinned Router core 1.171.34 runs hash
scroll on onRendered; SessionView withholds private content until verification and
cache disposal/router invalidation settle. Hypothesis: target is absent at Router's
initial render scroll. Small correction: Guide reads Router hash and scrolls only
its four known mounted sections on mount/hash change, without focus/navigation,
request, timer, storage or mirrored state. Focused regression verifies mounted build
is the scroll target. Fresh compiled matrix reruns unchanged scroll assertions.
References: https://tanstack.com/router/latest/docs/guide/scroll-restoration and
https://react.dev/learn/manipulating-the-dom-with-refs. Documented Router hash
support and React non-destructive scrolling do not guarantee session-gated timing;
the pinned source and observed failure establish this local composition issue.

Compiled Guide Chromium matrix passed all four widths/both themes with the exact
original scroll assertions after the scoped correction. Inspected initial desktop
light, expanded manual-copy fallback 320px dark, expanded Help 375px light and
selected-provider desktop dark captures. Compared with 370's title-only disclosures:
existing descriptions now explain recipe choice before opening; goal headings and
visible create-first/generic boundary improve navigation. Reading width stays
bounded; expanded long prompts/help wrap, and only selected provider detail appears.
No tall repeated full-prompt grid, nested summary controls or sidebar. All provider
claims/source/review dates are untouched; installation remains independently unproven.
Copy map: Start -> Create and connect, Build -> Continue and review, Live -> Release
and share, Help -> Troubleshoot (headings only; anchor/jump labels unchanged).
All seven recipe identities/prompts/descriptions and four help answers retained.
No functionality/tests retired. Guide controls and ProjectAgentSetup reuse the same
registry/presenter/copy owner. Capture runner had an HttpServer union-type guard
error; it was temporary and is removed, not part of the clean candidate.

Clean acceptance checkpoint: one fresh corepack pnpm check --force must establish
all deterministic graph owners on the final Guide/shared-disclosure/tests/docs
candidate; focused 32/32, affected build and compiled Guide matrix cannot establish
all DB/workerd/type/architecture owners. Exact scope is the complete repository
check, zero cache; no deployment/provider/cloud/reset. Standard local DB/workerd
fixtures need host listener/process/Docker access and retain standard teardown.
The existing explicit compiled design-system command checks Project setup and
shared-consumer lifetime as well as the new Guide matrix, with owned servers and
browser finally cleanup. Temporary capture runner and four PNGs removed before
these checks. Inspect diff/untracked paths and Docker inventory after acceptance;
retain only bounded redacted outcomes here, remove exact task-owned logs.


## Final acceptance and cleanup

Fresh `corepack pnpm check --force` passed **32/32 tasks, zero cached**, in
**3m27.127s**, including **287/287 dashboard tests**. Clean focused Guide/setup/shell
proof passed **32/32**; dashboard typecheck/build and docs checks passed. Both the
focused compiled Guide matrix and existing complete `test:design-system` command
passed. The latter includes shared Project setup, real native clipboard, shell
Form/iframe/account lifetime, generated Auth/theme/exclusion and other retained
view proofs. These synthetic browser checks establish local presentation, not
provider installation, hosted authorization or a rollout. No cloud/deploy/reset.
Normal bundler/jsdom/local-binding and fault-injection diagnostics remain nonfatal;
no gate failure, coverage waiver, timeout/retry or dependency change retained.

Docs impact: updated control-panel-frontend.md, dashboard-view-design.md,
design-system.md, testing.md and docs/README.md for implemented Guide composition,
shared disclosure focus and session-gated hash scrolling/browser proof. Parent/task/
queue now advance to **379**; parent 369 remains open. All provider instructions,
source attribution, reviewed dates, seven recipes and four help answers retained.

Debug residues: removed exact owned temporary task378-review.ts runner, four
synthetic PNGs and task378 logs after recording bounded outcomes here. Browser/
contexts and loopback servers closed through finally; standard test fixtures
settled through owning teardown. Normal ignored build outputs/caches remain
tooling-owned. No debug route, trust bypass, stored private context, trace,
provider resource or unresolved owned cleanup retained. The new guide-browser.ts
is permanent presentation regression coverage under the existing explicit command.
