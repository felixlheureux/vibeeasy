# Task 168 — Launch assistant onboarding

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [165](165-chatgpt-installable-plugin-package.md), [166](166-claude-launch-installation.md), [427](427-supported-assistants-connect-guidance.md)
**Open questions:** none

## Goal

Make ChatGPT and Claude onboarding use each host's simplest verified production installation path.

### Why now / dependency

Child of [Task 164](164-launch-assistant-integrations-and-installation.md); consumes Tasks 165–166 artifacts and actual listing/installation availability. Completed Task 157 remains unchanged. An unpublished artifact does not justify showing a working directory-install button.

## Scope

Independent/deferred prerequisite: this file is not automatically admitted at the end of the active queue. Preserve its stated prerequisites and obtain the already-required assignment/promotion before execution; this formatting update does not admit it.

### Scope

Expected to change: existing guide definitions, shared renderer and focused onboarding tests. May change existing frontend configuration projection only to express local versus deployed endpoint eligibility through its established owner. Do not change provider packages, service semantics, completed task records, Project workflows, preset styling, or build an embedded chat.

### Stop condition / non-goals

Stop when shared onboarding reflects verified launch installation paths with the above evidence. No new connection database/API, onboarding state machine, embedded LLM, host-specific business behavior, unrelated UI polish or dependency upgrades.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 — launch prerequisite

### Required context

Read [TEMPLATE.md](TEMPLATE.md), [frontend architecture](../docs/control-panel-frontend.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), [external research](../docs/external-dependency-research.md), and the two supported host-task results. Preserve the [Task 158 conversation contract](158-conversational-project-workflow-and-continuity.md).

### Current implementation / starting map

- `apps/control-panel/src/features/getting-started/guides.ts`: one typed guide-content owner, source/review metadata and shared entry prompt.
- `apps/control-panel/src/features/getting-started/getting-started.tsx`: shared onboarding/help renderer.
- Existing Projects route, Getting started route, browser tests and canonical frontend configuration projection: preserve Task-157 empty/non-empty behavior and current preset controls.

Current gap: ChatGPT default guidance exposes the developer testing path; local development displays localhost as a copyable connection value even though a hosted assistant cannot reach it directly.

## Decisions and invariants

**Current support boundary:** [427](427-supported-assistants-connect-guidance.md) establishes ChatGPT and Claude as the official choices. Gemini onboarding is removed; no artifact, guide or launch prerequisite remains. Host-specific research must establish current eligibility and mechanisms when this independent task is admitted; this rewrite does not claim a provider feature is available.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One mergeable outcome: existing onboarding consumes verified launch installation paths. Approximately 30–90 minutes; guide model/rendering/tests are three tightly coupled boundaries; two milestones; one failure model (installation unavailable/incomplete). Apply the [authoring engineering rules](TEMPLATE.md); split any new connection-status API or protocol work.

### Engineering-quality gate / locked invariants

Authoritative path: existing guide content → shared Getting started component; existing Projects Query → browser transport/BFF → ProjectsService remains Project truth. Guide state is transient UI state. Host installation/grants are host/Auth truth; clicking, copying, dashboard login or Project existence cannot prove this assistant is connected. No new persisted onboarding state or backend mutation is required. Repeated navigation/copy/open actions are harmless; external navigation failures leave a visible retry/manual alternative.

Rule → owner → observable proof:

- Preset/accessibility → existing committed UI controls and frontend rules → keyboard-operable host choice, labelled links/disclosures, narrow viewport without restyling.
- Server/cache ownership → existing Projects queries/session teardown → guide switching does not create a Project, fabricate readiness or leak prior-account state.
- Coordinates → existing EnvironmentConfig-derived frontend projection → production uses public HTTPS; local mode explains deployed endpoint/tunnel prerequisites rather than recommending direct localhost for hosted assistants.
- Shared content → `assistantGuides` and existing entry prompt → empty-state and persistent-help surfaces consume one maintained source.
- Testing → existing component/browser runners → meaningful availability/fallback/copy-failure proof, actual build and onboarding smoke where configured.

No new submission form, public API/schema, connection-status endpoint, auth mechanism or operational timeout is needed; corresponding template rules are excluded. If implementation needs one, split it before coding.

### External research questions

Revalidate actual published listing/install links and supported account/surfaces against official host sources and Tasks 165–166 evidence. Does the link install, open a listing, or merely open an assistant home page? Which manual actions remain required? Is directory publication actually live? Record source/date and observed behavior; do not synthesize undocumented URL parameters or claim auto-install.

### Engineering proof obligations

Both officially supported launch hosts are primary options. Published integrations use their verified listing/install path, followed by clear sign-in/consent/start guidance. Manual MCP details move to Advanced where an easier supported path exists. Host-required manual setup remains explicit where unavoidable. Unpublished/rejected/restricted paths stay truthful and leave Task 164 pending. Production never shows localhost; local mode does not offer a known-unreachable endpoint as working hosted-client setup. Existing Projects, help, prompt and connection-status truth remain correct.

## Behavior and acceptance

- [ ] AC1: ChatGPT and Claude are default launch choices with verified installation/eligibility content.
- [ ] AC2: Available published integrations use verified installation/listing links; unpublished/restricted states never imply availability.
- [ ] AC3: Manual endpoint/developer setup is advanced where avoidable; unavoidable host requirements remain explicit.
- [ ] AC4: Production setup uses public HTTPS and local setup never claims direct localhost works for hosted assistants.
- [ ] AC5: Existing prompt, Projects-primary behavior, persistent help and connection-status truth are preserved.
- [ ] AC6: Focused tests/build/repository check pass; browser evidence and unavailable external checks are reported accurately.
- [ ] AC7: Accessibility, preset fidelity, configuration ownership and docs impact are proven without new business paths.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

Listing unavailable/unpublished or account policy blocks access → truthful limitation, advanced guidance/other host choices, no false completion. Clipboard fails → selectable manual value. Local environment → explain public HTTPS/tunnel prerequisite. Auth changes while guide is open → existing session/cache isolation. Upstream path changes → update single guide owner after verification, not component-local copies.

## Implementation plan

### Milestone 1 — installation-aware guide content

Extend the existing typed guide boundary minimally for verified installation links, eligibility and manual fallback. Retain maintainers' official source/review metadata and reuse canonical environment coordinates. Preserve existing prompt and Project query paths. Validate guide rendering and unavailable/unpublished/local states.

### Milestone 2 — shared onboarding presentation and proof

Render one clear primary host action with concise remaining sign-in/consent/start steps. Use existing preset controls and native disclosure for advanced/manual instructions. Prove empty-state and persistent-help consistency, keyboard operation, copy failure and no false connection badges. Run focused checks, build and available browser smoke.

## Removal and documentation

### Documentation impact

Update frontend docs only if durable guide/content ownership changes. Keep volatile host steps and availability in maintained guide metadata. Update parent release evidence truthfully, without reopening Task 157 or rewriting its completion history.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

Run focused control-panel Vitest, `corepack pnpm --filter @vibeeasy/control-panel typecheck`, control-panel build, then `corepack pnpm check`. Use existing local/deployed browser onboarding smoke commands after inspecting current scripts; report target and prerequisites. UI fixtures prove UI behavior only; actual host installation proof belongs to Tasks 165–166 and the parent release gate.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`168-launch-assistant-onboarding`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Implemented:
Engineering evidence: authoritative path; state/trust model; config owner; frontend rules/proof.
Research: verified installation links, supported surfaces, official source/date.
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
