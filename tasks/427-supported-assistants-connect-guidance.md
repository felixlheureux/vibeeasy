# Task 427 — Clarify Officially Supported Assistants in Connect Agent

**Status:** Complete — 2026-10-12. **Priority:** P1, small UI copy/list change.
**Queue:** after [421](421-required-guidance-hosted-acceptance.md), before independent Tasks324/339. This is queue placement, not a new technical dependency on guidance enforcement. Preserve already-admitted work and completed task evidence.

## Goal

Every control-panel assistant connection surface clearly says that VibeEasy officially supports only ChatGPT and Claude, labels other assistants as unsupported, and no longer lists Gemini.

## Task-size / engineering-quality gate

One small outcome, one milestone, two existing implementation owners: `guides.ts` owns assistant content/list; `getting-started.tsx` owns shared selection/instructions. Reuse these across Guide and both handoffs. No new support registry, API, dependency or onboarding flow.

- **State/trust:** selection remains local React state; selecting, opening or copying never claims connection/authorization. Existing account/session teardown, keyboard selection and copy feedback remain intact.
- **Evidence/config:** this support policy is explicit human direction, not a claim of a new interoperability test. No backend/provider behavior, public schema, runtime knob or timeout changes. No external research is needed for this policy-only change; verify existing official sources only if changing host-specific setup instructions.
- **Applicable rules → owner → proof:** shared UI reuse → `AssistantChoices`/`AssistantInstructions` → identical policy in Guide/new/existing Project setup; design/accessibility → current components/tokens → readable desktop/mobile copy and keyboard choices; tests → existing UI/browser cases → retained copy/link/focus behavior. No Form/Query/network architecture work is needed for static policy copy.

## Required context / starting map

Read [root AGENTS](../AGENTS.md), [dashboard AGENTS](../apps/control-panel/AGENTS.md), [documentation contract](../docs/README.md), [frontend guide](../docs/control-panel-frontend.md#guide-and-assistant-setup), [design system](../docs/design-system.md), [testing](../docs/testing.md#control-panel-tests), [task authoring](../docs/task-authoring.md) and [template](TEMPLATE.md).

Current baseline `8aeb2969de28b981982f31ff6ed5aa983af5ca98`:
- `apps/control-panel/src/features/getting-started/guides.ts`: `assistantGuides` currently contains ChatGPT, Claude, Gemini and Other.
- `getting-started.tsx`: shared `AssistantChoices`, `AssistantInstructions`, `AssistantConnection`.
- `assistant-handoff.tsx`: composes the same choices/instructions for `project-agent-setup.tsx` and `new-project-agent-setup.tsx`; `guide.tsx` uses `AssistantConnection`.
- Existing `guide.test.tsx` explicitly expects Gemini/Spark. `apps/control-panel/scripts/project-agent-setup-browser.ts` uses Gemini for external-link/popup coverage; both handoff tests also depend on selector ordering.

Paths are relative to the getting-started feature unless fully qualified. Inspect current code first and preserve newer correct behavior.

## Locked copy / scope

Show this concise neutral note immediately above the assistant choices, visible before selection and outside Advanced details:

> VibeEasy officially supports ChatGPT and Claude. Other AI assistants are not officially supported and may not work correctly.

Keep **ChatGPT**, **Claude**, and **Other (unsupported)** as choices. Remove Gemini's entry, dedicated setup steps and link from this shared UI catalog. Keep Other's existing generic connection instructions and URL copy, with its unsupported status clear before the steps. Preserve ChatGPT/Claude account availability qualifications; official support is not a guarantee for every account or proof of connection.

**Expected to change:** `guides.ts`, shared `getting-started.tsx`, existing affected UI/browser assertions and the frontend guide's support-policy paragraph. **May change:** a shared consumer only if necessary to avoid duplicate/missing copy. Placement/spacing may use current styles. **Do not change:** auth/OAuth or backend client acceptance, Google account sign-in, MCP behavior, prompts, guidance enforcement, infrastructure, dependencies or historical Gemini task/test evidence. No Gemini-specific warning, disparaging text or client blacklist.

## Implementation — one milestone

Remove Gemini from the canonical list and add the shared policy note at the selection owner so Guide and new/existing Project handoffs agree. Label Other clearly and reconcile any nearby wording that contradicts the policy without inventing new hosted acceptance claims. Keep the existing presentation; no new banner/dialog or confirmation.

Update existing affected expectations: use ChatGPT or Claude for the current safe external-link/popup coverage, retain keyboard navigation/copy/focus assertions, and adjust Other's label/order expectations. Verify the removed choice is absent and the support note appears before selection. No new test framework or provider compatibility campaign.

## Verification / documentation impact

Run the affected existing control-panel tests, starting with:
`corepack pnpm --filter @vibeeasy/control-panel test src/features/getting-started/guide.test.tsx src/features/getting-started/project-agent-setup.test.tsx src/features/getting-started/new-project-agent-setup.test.tsx`.

Review the compiled Guide and both handoffs at desktop/mobile sizes using the existing browser harness; preserve mocked external-link interception rather than contacting or signing into providers. Then affected typecheck/build, `corepack pnpm docs:check` and the final required `corepack pnpm check`. No repeated broad gates during editing, live host login, cloud resources or hosted compatibility testing for a static copy/list change.

Update only the implemented support policy in `docs/control-panel-frontend.md` and this task/queue status. Preserve historical verification records and avoid describing this task as a backend restriction.

## Acceptance / stop condition

- [x] Guide and both Project handoffs show the same support note before assistant selection.
- [x] ChatGPT and Claude are the only officially supported choices; Other is visibly unsupported; Gemini and its setup instructions are absent from these surfaces.
- [x] Existing connection URL copy, qualified setup guidance, keyboard/focus and external-link safety still work.
- [x] Affected existing checks, rendered review, final verification and docs are recorded accurately.

Stop after this UI clarification. Report [template completion fields](TEMPLATE.md#completion-report) concisely: owners changed, preserved behavior, actual checks/rendered surfaces, docs and any limitation. Audit temporary artifacts and report `Debug residues: removed / intentionally retained / unresolved`. Do not begin provider removal or unrelated cleanup.

## Execution record — 2026-10-12

Direct human instruction executes Task 427 now and authorizes deployment; other queued work remains intact. `guides.ts` owns the three-entry catalog; `AssistantChoices` owns the shared policy note. Selection remains local, with no provider/API behavior changes. Docs impact: frontend support policy and task/queue evidence.

Focused UI regression: 3 files / 13 tests passed. Dashboard typecheck and build passed (sandbox denied Wrangler’s external log-file write; build itself completed).

Cost checkpoint: compiled browser review asks whether all three real compiled surfaces preserve selection, copy, focus, safe intercepted links and mobile reflow. Existing Guide/creation/Project browser fixtures are reused with synthetic identities; component tests cannot prove browser layout/popup behavior. Target: loopback static build, no provider resources. Temporary runner/screenshots/logs will be removed after review. Final `corepack pnpm check` is the required fresh deterministic acceptance on the cleaned candidate; narrower checks cannot replace that obligation. Dashboard-only development deployment uses the existing release/Sentry/Wrangler path after acceptance; no backend or infrastructure rollout is needed. Publication must be inspected before any replay if its result is unknown.

Browser evidence: Guide and new-Project creation fixtures completed across their desktop/mobile light/dark matrices. Inspected actual screenshots at 1440px and 375px for Guide and both handoffs: note precedes choices; unsupported label wraps cleanly; no overflow. The wider Project-surfaces fixture reached successful handoff checks at 1440px/800px light/dark and 375px light before failing later at `project-surfaces-browser.ts:336` waiting 5s for the unrelated Database heading (no element). That broad fixture is not claimed passed. Hypothesis: state-heavy unrelated view sequencing is responsible; smallest scoped experiment runs existing `reviewProjectAgentSetup` directly against the compiled overview with the same synthetic Project/identity DTO boundary at 1440/375/320px light/dark. No product correction or timeout change is warranted by this unrelated failure. Owned browsers/servers closed on failure; redacted evidence retained here.

Scoped existing-Project Chromium acceptance passed all six 1440/375/320px light/dark cases with keyboard selection, intercepted Claude popup/return, clipboard fallback/recovery and Already connected focus/state preservation. Initial scoped runner omitted the overview’s workspace read fixture; corrected by reusing its existing cold-workspace and empty-production DTOs, with unexpected requests still rejected. All owned contexts/servers closed.

First full gate: 18 successful / 22 total, zero cached, stopped on two `projects.test.tsx` cases that still selected Gemini. This is missed active regression expectation migration, not a product failure. Also found current local smoke/first-Project browser selectors requiring the same migration. Updated these existing cases to supported assistants while preserving clipboard replacement, eligibility, keyboard/focus and reflow assertions; historical task records remain untouched. Focused four-file regression precedes another fresh full gate. New evidence is these additional current consumers; no timeout or coverage change.

Clean-candidate affected regression: 4 files / 28 tests passed. Search of active dashboard/browser/local fixtures now finds Gemini only in absence assertions. Compiled Guide and new-Project fixture matrices and direct existing-Project handoff are passed; the unrelated broad Database-view failure remains an explicitly recorded limitation. No live provider login or compatibility campaign was run. Research: no host setup instructions changed; support policy follows direct human direction. Deployment uses the repository’s existing dashboard-only command, checked against current official Wrangler command documentation and installed CLI behavior.

## Completion report

- Owners changed: canonical `guides.ts` catalog and shared `AssistantChoices` policy note; existing Guide/handoff/Projects UI tests and current compiled/local browser selectors updated. No API, auth, prompts, dependencies, infrastructure or host-specific setup changes.
- Preserved: qualified ChatGPT/Claude availability, Other generic instructions/URL copy, safe fixed links, keyboard/focus, clipboard failure/stale-feedback handling and account/session teardown. Selecting/opening/copying never claims authorization.
- Checks: affected UI **28/28**; dashboard typecheck/build; docs check; fresh final `corepack pnpm check` **32/32 tasks, zero cached, 3m35.222s**. First full-gate stale Gemini failures are recorded above and corrected.
- Rendered proof: compiled Guide and new-Project fixtures passed; scoped existing-Project handoff passed six desktop/mobile/light/dark cases. Actual 1440px/375px screenshots of all three surfaces inspected. Broad unrelated Database heading failure remains recorded, not waived or called passed. Updated real-local smoke selectors were typechecked by the full gate; that backend journey was not rerun for this static policy change.
- Deployment: existing **development dashboard-only** path completed; `dash-dev` version **0fd79ab4-85cd-45b2-b678-da728dc8f871**, source base `78ea4d7f8ec0d061071d9d5c4bfe40527d752788` plus this reviewed Task427 diff. Sentry maps prepared/uploaded through the established path. No Auth/Platform/Dispatch/Preview rollout or production environment deployment.
- Hosted read proof: `/guide` returned 200; served `getting-started-CC50u0H8.js` matched local published bytes (SHA-256 `3680c965b7ece4f01f72d8975556be28f8e5ad1ad7101ef50b9375845e65de82`), with support note and unsupported label present and Gemini setup absent. This is asset publication proof, not authenticated hosted rendering or assistant interoperability.
- Docs impact: `docs/control-panel-frontend.md` support policy and task/queue completion evidence updated. Research: static support policy requires no external compatibility research; deployment command reviewed against current [official Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/). Provider compatibility tests: not run, outside this policy-only scope.
- Debug residues: **removed**. Temporary browser runners, synthetic screenshots and task logs removed after bounded evidence was recorded; owned loopback servers/browser contexts closed. Standard ignored build/deployment/cache outputs and the accepted dashboard publication intentionally retained. No unresolved owned resource.
