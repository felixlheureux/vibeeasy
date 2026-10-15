# Task 486 — Show saved, pending and failed source clearly in the dashboard

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [502](502-simple-agent-development-guidance.md)
**Open questions:** none

## Goal

Make Working and Code views visibly distinguish recoverable source from edits still awaiting a save.

### Why now / dependency

Execute after 502 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

#### Expected to change

- apps/control-panel/src/features/projects/components/working-app.tsx and project-code.tsx
- apps/control-panel/src/features/projects/components/source-download.tsx
- the retained workspace/source status presenter from 506; no deleted preview-message helper
- apps/control-panel/src/features/projects/api.ts / queries.ts only where new schema projection requires

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Existing views truthfully expose source persistence. No history browser, manual autosave button, new preview workflow or redesign of the whole dashboard.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [502](502-simple-agent-development-guidance.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md)
- [docs/dashboard-view-design.md](../docs/dashboard-view-design.md)

### Current implementation / starting map

- apps/control-panel/AGENTS.md and docs/control-panel-frontend.md — mandatory UI boundaries
- The workspace-summary presenter introduced by 506 (currently apps/control-panel/src/features/projects/components/working-app.tsx) — inspect the actual retained owner; do not recreate deleted working-app-message/iframe helpers
- apps/control-panel/src/features/projects/components/project-code.tsx and source-download.tsx — saved code/download
- apps/control-panel/src/features/projects/api.ts and queries.ts — scoped request/query ownership

**Known-good pattern:** Reuse the existing selected design system, Alert/Button/status composition, scoped TanStack Query keys and query cancellation. No new page, styling framework, persistent source cache or polling service.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Reuse pinned TanStack Query and existing scoped-lifetime pattern; check official APIs only if a changed cancellation/refetch mechanism requires it. No new provider research or UI framework.
- **Configuration:** Use current dashboard freshness/polling policy; new timing must have a semantic RuntimeConfig/browser projection owner. Formatting constants remain local.
- **Applicable rules → owner → observable proof:** UI→shared schema/Query→observable states; fieldless actions do not need TanStack Form. Follow design-system variants, accessible status/focus, mobile layout and private cache teardown.

### Locked decisions / invariants

- Render the canonical 485 projection: never saved, saving/pending, saved-at/revision, failed with retained previous save, and observation unknown. Show explicit risk when changes are pending; never label local application readiness or Live availability as saved source.
- Keep source persistence independent of release state and optional local application health. A download describes the selected saved revision and warns if newer observed work is pending; a fresh dev DB reset message does not imply lost source.
- Passive Projects/Working/Code rendering and refetch never call ensure/start/checkpoint/deploy. Extend 506's workspace summary and confirmed Live review; no preview button, iframe or session is reintroduced.
- Errors have inline useful cause/action/correlation and are not toast-only. Account/Project switch cancels and rejects stale results; inaccessible states do not retain private revision or error content from a previous account.

### Separate durability, verification and publication

**Saved** means the exact captured bytes were published durably; it does not certify application-level consistency or passing checks. **Verified** describes actual checks against an identified revision and their result, never a blanket property inferred from saving. **Release queued** means an admitted deployment intent, and **Live** means the confirmed active release. Background save/retirement creates no deployment intent. A user-requested checkpoint follows the existing explicit release policy, pins exact source and may queue deployment; it does not claim Live until confirmation. Keep verification presentation conditional on real evidence rather than adding a new status subsystem. Test saved-but-invalid code, a pending build and a failed release with previous Live intact.

### One visibility-aware refresh policy

Implement the dashboard row of the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets) in the existing browser-only dashboardQueryPolicy. Use one account/Project-scoped TanStack Query owner shared by current workspace/save consumers, not independent component intervals. Poll only observed progressing/pending states while visible; double delay on unchanged pending evidence up to the cap and reset on material progress. Settled, blocked, unknown/error and cold states have no automatic timer; preserve explicit refresh and normal focus/reconnect freshness. New changes become visible on these fresh reads without waking compute. Abort on unmount/account/Project switch and reject late results. Preserve the existing one transient read retry; no mutation retries or new WebSocket/push service. Test fake-time/visibility transitions and two components sharing the query. 485/498 own payload semantics, not this task; [529](529-workspace-request-budget-acceptance.md) consumes the measured browser-to-DO trace.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Working and Code display the actual saved/pending/failed/unknown source state, preserve the last good save on failure, reject stale account results and never start compute or publish on passive reads. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (present source durability in the existing views) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (verify actual interaction and accessibility) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

- [ ] AC8: Shared queries obey configured adaptive visible-only refresh; hidden/settled/blocked/error/unmounted views stop timers and scope changes cannot leak or apply stale results.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Two consumers, unchanged pending state, progress, hide/show, error and Project/account switch | Shared queries obey configured adaptive visible-only refresh; hidden/settled/blocked/error/unmounted views stop timers and scope changes cannot leak or apply stale results. | 486 existing query/component and browser journey tests with injected policy; 529 ledger |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Polling/network error | Show observation uncertainty without clearing the last known completed save or promising current durability. |
| Account/Project switch with in-flight response | Ignore stale scoped result, clear private UI state and cancel owned work. |
| Save blocked by unsupported file/quota | Show the safe actionable cause and pending risk; do not offer deployment as a source-save repair. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Consume source state through current queries

**Deliverable and implementation:** Use shared parsed contracts and existing scoped keys. Derive display state rather than copying server state into parallel React/Zustand storage. Keep existing bounded refetch/visibility behavior and avoid a second timer.

### Milestone 2 — Present source durability in the existing views

**Deliverable and implementation:** Add concise saved time/pending/failure presentation using current components. Update download eligibility to completed saved source. Keep checkpoint/release controls separate and retain the preview-free workspace summary and confirmed Live navigation.

### Milestone 3 — Verify actual interaction and accessibility

**Deliverable and implementation:** Cover pending→saved, retained-save+failure, unknown, cold+saved, never-saved, account switch and late response. Review compiled desktop/mobile views and keyboard/announcements; use targeted failure fixtures plus the existing backend-backed Working journey.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/dashboard-view-design.md](../docs/dashboard-view-design.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/control-panel test src/features/projects/queries.test.tsx src/features/projects/components/source-download.test.tsx
corepack pnpm --filter @vibeeasy/control-panel test:working-app-ui
corepack pnpm --filter @vibeeasy/control-panel test:source-download-ui
```

Add a focused component test beside the actual changed Working/Code presenter if missing. Browser checks must verify no ensure/start/checkpoint/deployment request or iframe on load/refetch, and navigation only to the confirmed Live release when present. Use the compiled summary script retained/renamed by 506; do not restore an obsolete test:working-app-ui alias.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`486-dashboard-source-save-visibility`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

