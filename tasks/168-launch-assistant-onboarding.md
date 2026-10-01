# Task 168 — Launch assistant onboarding

**Priority:** P0 — launch prerequisite

## Task-size gate — must pass before implementation

One mergeable outcome: existing onboarding consumes verified launch installation paths. Approximately 30–90 minutes; guide model/rendering/tests are three tightly coupled boundaries; two milestones; one failure model (installation unavailable/incomplete). Apply the [template engineering-quality gate](TEMPLATE.md); split any new connection-status API or protocol work.

## Goal

Make ChatGPT, Gemini, and Claude onboarding use each host's simplest verified production installation path.

## Why now / dependency

Child of [Task 164](164-launch-assistant-integrations-and-installation.md); consumes Tasks 165–167 artifacts and actual listing/installation availability. Completed Task 157 remains unchanged. An unpublished artifact does not justify showing a working directory-install button.

## Required context

Read [TEMPLATE.md](TEMPLATE.md), [frontend architecture](../docs/control-panel-frontend.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), [external research](../docs/external-dependency-research.md), and the three host-task results. Preserve the [Task 158 conversation contract](158-conversational-project-workflow-and-continuity.md).

## Current implementation / starting map

- `apps/control-panel/src/features/getting-started/guides.ts`: one typed guide-content owner, source/review metadata and shared entry prompt.
- `apps/control-panel/src/features/getting-started/getting-started.tsx`: shared onboarding/help renderer.
- Existing Projects route, Getting started route, browser tests and canonical frontend configuration projection: preserve Task-157 empty/non-empty behavior and current preset controls.

Current gap: ChatGPT default guidance exposes the developer testing path; local development displays localhost as a copyable connection value even though a hosted assistant cannot reach it directly.

## Engineering-quality gate / locked invariants

Authoritative path: existing guide content → shared Getting started component; existing Projects Query → browser transport/BFF → ProjectsService remains Project truth. Guide state is transient UI state. Host installation/grants are host/Auth truth; clicking, copying, dashboard login or Project existence cannot prove this assistant is connected. No new persisted onboarding state or backend mutation is required. Repeated navigation/copy/open actions are harmless; external navigation failures leave a visible retry/manual alternative.

Rule → owner → observable proof:

- Preset/accessibility → existing committed UI controls and frontend rules → keyboard-operable host choice, labelled links/disclosures, narrow viewport without restyling.
- Server/cache ownership → existing Projects queries/session teardown → guide switching does not create a Project, fabricate readiness or leak prior-account state.
- Coordinates → existing EnvironmentConfig-derived frontend projection → production uses public HTTPS; local mode explains deployed endpoint/tunnel prerequisites rather than recommending direct localhost for hosted assistants.
- Shared content → `assistantGuides` and existing entry prompt → empty-state and persistent-help surfaces consume one maintained source.
- Testing → existing component/browser runners → meaningful availability/fallback/copy-failure proof, actual build and onboarding smoke where configured.

No new submission form, public API/schema, connection-status endpoint, auth mechanism or operational timeout is needed; corresponding template rules are excluded. If implementation needs one, split it before coding.

## Scope

Expected to change: existing guide definitions, shared renderer and focused onboarding tests. May change existing frontend configuration projection only to express local versus deployed endpoint eligibility through its established owner. Do not change provider packages, service semantics, completed task records, Project workflows, preset styling, or build an embedded chat.

## External research questions

Revalidate actual published listing/install links and supported account/surfaces against official host sources and Tasks 165–167 evidence. Does the link install, open a listing, or merely open an assistant home page? Which manual actions remain required? Is directory publication actually live? Record source/date and observed behavior; do not synthesize undocumented URL parameters or claim auto-install.

## Engineering proof obligations

All three launch hosts are primary options. Published integrations use their verified listing/install path, followed by clear sign-in/consent/start guidance. Manual MCP details move to Advanced where an easier supported path exists. Host-required manual setup remains explicit where unavoidable. Unpublished/rejected/restricted paths stay truthful and leave Task 164 pending. Production never shows localhost; local mode does not offer a known-unreachable endpoint as working hosted-client setup. Existing Projects, help, prompt and connection-status truth remain correct.

## Implementation playbook

### Milestone 1 — installation-aware guide content

Extend the existing typed guide boundary minimally for verified installation links, eligibility and manual fallback. Retain maintainers' official source/review metadata and reuse canonical environment coordinates. Preserve existing prompt and Project query paths. Validate guide rendering and unavailable/unpublished/local states.

### Milestone 2 — shared onboarding presentation and proof

Render one clear primary host action with concise remaining sign-in/consent/start steps. Use existing preset controls and native disclosure for advanced/manual instructions. Prove empty-state and persistent-help consistency, keyboard operation, copy failure and no false connection badges. Run focused checks, build and available browser smoke.

## Failure / recovery cases

Listing unavailable/unpublished or account policy blocks access → truthful limitation, advanced guidance/other host choices, no false completion. Clipboard fails → selectable manual value. Local environment → explain public HTTPS/tunnel prerequisite. Auth changes while guide is open → existing session/cache isolation. Upstream path changes → update single guide owner after verification, not component-local copies.

## Tests / verification ladder

Run focused control-panel Vitest, `corepack pnpm --filter @vibeeasy/control-panel typecheck`, control-panel build, then `corepack pnpm check`. Use existing local/deployed browser onboarding smoke commands after inspecting current scripts; report target and prerequisites. UI fixtures prove UI behavior only; actual host installation proof belongs to Tasks 165–167 and the parent release gate.

## Documentation impact

Update frontend docs only if durable guide/content ownership changes. Keep volatile host steps and availability in maintained guide metadata. Update parent release evidence truthfully, without reopening Task 157 or rewriting its completion history.

## Acceptance criteria

- [ ] ChatGPT, Gemini and Claude are default launch choices with verified installation/eligibility content.
- [ ] Available published integrations use verified installation/listing links; unpublished/restricted states never imply availability.
- [ ] Manual endpoint/developer setup is advanced where avoidable; unavoidable host requirements remain explicit.
- [ ] Production setup uses public HTTPS and local setup never claims direct localhost works for hosted assistants.
- [ ] Existing prompt, Projects-primary behavior, persistent help and connection-status truth are preserved.
- [ ] Focused tests/build/repository check pass; browser evidence and unavailable external checks are reported accurately.
- [ ] Accessibility, preset fidelity, configuration ownership and docs impact are proven without new business paths.

## Stop condition / non-goals

Stop when shared onboarding reflects verified launch installation paths with the above evidence. No new connection database/API, onboarding state machine, embedded LLM, host-specific business behavior, unrelated UI polish or dependency upgrades.

## Completion report

Implemented:
Engineering evidence: authoritative path; state/trust model; config owner; frontend rules/proof.
Research: verified installation links, supported surfaces, official source/date.
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
