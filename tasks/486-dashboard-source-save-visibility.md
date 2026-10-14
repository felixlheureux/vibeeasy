# Task 486 — Show saved, pending and failed source clearly in the dashboard

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [502](502-simple-agent-development-guidance.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Make Working and Code views visibly distinguish recoverable source from edits still awaiting a save.

## Why now / dependency

Execute after 502 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md)
- [docs/dashboard-view-design.md](../docs/dashboard-view-design.md)

## Current implementation / starting map

- apps/control-panel/AGENTS.md and docs/control-panel-frontend.md — mandatory UI boundaries
- The workspace-summary presenter introduced by 506 (currently apps/control-panel/src/features/projects/components/working-app.tsx) — inspect the actual retained owner; do not recreate deleted working-app-message/iframe helpers
- apps/control-panel/src/features/projects/components/project-code.tsx and source-download.tsx — saved code/download
- apps/control-panel/src/features/projects/api.ts and queries.ts — scoped request/query ownership

**Known-good pattern:** Reuse the existing selected design system, Alert/Button/status composition, scoped TanStack Query keys and query cancellation. No new page, styling framework, persistent source cache or polling service.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Reuse pinned TanStack Query and existing scoped-lifetime pattern; check official APIs only if a changed cancellation/refetch mechanism requires it. No new provider research or UI framework.
- **Configuration:** Use current dashboard freshness/polling policy; new timing must have a semantic RuntimeConfig/browser projection owner. Formatting constants remain local.
- **Applicable rules → owner → observable proof:** UI→shared schema/Query→observable states; fieldless actions do not need TanStack Form. Follow design-system variants, accessible status/focus, mobile layout and private cache teardown.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Render the canonical 485 projection: never saved, saving/pending, saved-at/revision, failed with retained previous save, and observation unknown. Show explicit risk when changes are pending; never label local application readiness or Live availability as saved source.
- Keep source persistence independent of release state and optional local application health. A download describes the selected saved revision and warns if newer observed work is pending; a fresh dev DB reset message does not imply lost source.
- Passive Projects/Working/Code rendering and refetch never call ensure/start/checkpoint/deploy. Extend 506's workspace summary and confirmed Live review; no preview button, iframe or session is reintroduced.
- Errors have inline useful cause/action/correlation and are not toast-only. Account/Project switch cancels and rejects stale results; inaccessible states do not retain private revision or error content from a previous account.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/control-panel/src/features/projects/components/working-app.tsx and project-code.tsx
- apps/control-panel/src/features/projects/components/source-download.tsx
- the retained workspace/source status presenter from 506; no deleted preview-message helper
- apps/control-panel/src/features/projects/api.ts / queries.ts only where new schema projection requires

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Consume source state through current queries

**Deliverable and implementation:** Use shared parsed contracts and existing scoped keys. Derive display state rather than copying server state into parallel React/Zustand storage. Keep existing bounded refetch/visibility behavior and avoid a second timer.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Present source durability in the existing views

**Deliverable and implementation:** Add concise saved time/pending/failure presentation using current components. Update download eligibility to completed saved source. Keep checkpoint/release controls separate and retain the preview-free workspace summary and confirmed Live navigation.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Verify actual interaction and accessibility

**Deliverable and implementation:** Cover pending→saved, retained-save+failure, unknown, cold+saved, never-saved, account switch and late response. Review compiled desktop/mobile views and keyboard/announcements; use targeted failure fixtures plus the existing backend-backed Working journey.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Polling/network error | Show observation uncertainty without clearing the last known completed save or promising current durability. |
| Account/Project switch with in-flight response | Ignore stale scoped result, clear private UI state and cancel owned work. |
| Save blocked by unsupported file/quota | Show the safe actionable cause and pending risk; do not offer deployment as a source-save repair. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/control-panel test src/features/projects/queries.test.tsx src/features/projects/components/source-download.test.tsx
corepack pnpm --filter @vibeeasy/control-panel test:working-app-ui
corepack pnpm --filter @vibeeasy/control-panel test:source-download-ui
```

Add a focused component test beside the actual changed Working/Code presenter if missing. Browser checks must verify no ensure/start/checkpoint/deployment request or iframe on load/refetch, and navigation only to the confirmed Live release when present. Use the compiled summary script retained/renamed by 506; do not restore an obsolete test:working-app-ui alias.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/dashboard-view-design.md](../docs/dashboard-view-design.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (consume source state through current queries) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (present source durability in the existing views) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (verify actual interaction and accessibility) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Existing views truthfully expose source persistence. No history browser, manual autosave button, new preview workflow or redesign of the whole dashboard.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

