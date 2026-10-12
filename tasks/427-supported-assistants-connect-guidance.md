# Task 427 — Clarify Officially Supported Assistants in Connect Agent

**Status:** Queued — 2026-10-12. **Priority:** P1, small UI copy/list change.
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

- [ ] Guide and both Project handoffs show the same support note before assistant selection.
- [ ] ChatGPT and Claude are the only officially supported choices; Other is visibly unsupported; Gemini and its setup instructions are absent from these surfaces.
- [ ] Existing connection URL copy, qualified setup guidance, keyboard/focus and external-link safety still work.
- [ ] Affected existing checks, rendered review, final verification and docs are recorded accurately.

Stop after this UI clarification. Report [template completion fields](TEMPLATE.md#completion-report) concisely: owners changed, preserved behavior, actual checks/rendered surfaces, docs and any limitation. Audit temporary artifacts and report `Debug residues: removed / intentionally retained / unresolved`. Do not begin provider removal or unrelated cleanup.
