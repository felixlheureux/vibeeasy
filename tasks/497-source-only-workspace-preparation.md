# Task 497 — Open and edit source without preparing the application runtime

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 496. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

## Task-size gate

One executable outcome across the tightly coupled owners listed below, at most three milestones and one primary failure model. Re-run the TEMPLATE.md sizing gate before coding; target one reviewable agent-sized diff. If current caller inventory makes this several independently mergeable outcomes, split before assignment rather than add milestones or a generic framework.
Preserve completed 450 and subsequent concurrent work. Read the current branch before editing. The parent authorizes replacement of the old workspace ownership invariant; it does not authorize weakening Project isolation, stale-writer protection or exact release publication.

## Goal

Allow cold source access and source repair without successful dependency or application-runtime preparation.

## Why now / dependency

prepare sets needsDependencies on a cold source operation whenever a developmentDbRecovery callback exists; ordinary file operations can depend on install/DB health.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), [debugging.md](../docs/debugging.md), and the specific documents in Documentation impact. Follow [external-dependency-research.md](../docs/external-dependency-research.md) for native/provider behavior; do not load unrelated frontend rules for a native-only task.

## Current implementation / starting map

- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/ide-runtime.ts
- apps/platform/src/sandbox/ide-service.ts
- apps/platform/src/ide/workspace-source.ts

**Known-good pattern:** Reuse the existing verified source restore/materialization and dependency fingerprint helpers; separate their invocation instead of adding a second hydrator.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Engineering-quality preflight

- **Authority/state:** trace public input → service → runtime owner → native/provider effect → evidence. Identify trusted Project/execution/generation and the atomic admission/publication point; no source file or log grants authority.
- **Race/retry:** record duplicate arrival, request loss, process exit versus cancellation, DO restart and physical replacement outcomes relevant to this Goal. Identify what can be safely inspected/repeated and what must not be relaunched.
- **Trust:** separate platform control metadata, customer-controlled argv/files/logs, bounded authorized output and secrets. Retain original useful causes through 450–470's diagnostic owners; cleanup/sink errors cannot replace the primary failure.
- **Configuration:** public IDs/status/cursors/bounds belong to contracts; resource byte/count/retention allocations to QuotaPolicy; wait/lifetime/backoff timing to RuntimeConfig; provider environment/bindings to existing configuration projection. Use no competing literals or new env knobs without a concrete need.
- **Applicable rules → owner → proof:** shared public shapes use packages/contracts/src/workspace.ts and actual service/transport consumers; native execution uses sandbox/native-* with real native proof where lifecycle is material; error fidelity uses existing errors/observability owners with retained-cause and secret-exclusion assertions. If a dashboard consumer changes, use its existing Query keys and shared status schema, with truthful unknown/error UI; do not add a Form or UI framework for fieldless actions.

## Locked decisions / invariants

- Split source availability from dependency preparation and application-role startup. read/list/write/edit must not install packages, restore/import/migrate D1, launch semantic/dev roles or require their readiness.
- Before 481, select the exact current checkpoint source through its existing integrity owner; after 481, consume latest saved source. Do not invent template fallback for missing/corrupt persisted source.
- Expose source-ready separately from dependency/application readiness. A prepared-source marker must not falsely claim node_modules, DB or dev readiness.
- Explicit ensure/command prerequisites may install dependencies using current fingerprints; a failed install leaves files readable and editable. Runtime configuration/migration errors cannot invalidate already verified source.
- Keep ensure default start_development_process:false and explicit on-demand local app startup. Hosted preview is removed by 505; do not restore it or remove database capability enforcement.

## Implementation decisions still open

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

## Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

## External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

## Engineering proof obligations

Assert absence of package install, DB mutation and role startup at the actual source preparation boundary, plus real native file repair. A mock-only no-call assertion does not prove native hydration fidelity.

## Implementation playbook

### Milestone 1 — Separate preparation capabilities and markers

**Deliverable / implementation:** Factor the existing prepare path into verified source availability and explicit runtime preparation; assign separate readiness facts and preserve physical generation.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 2 — Rewire ordinary file operations

**Deliverable / implementation:** Route read/list/write/edit to source preparation only; keep dependency/DB/role preparation with actual consumers. Remove cold-read recovery-callback coupling.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 3 — Prove repair after broken configuration

**Deliverable / implementation:** Use an invalid package/lock/config and failing install/migration to prove source reads and a corrective edit still work without calling the failing prerequisite again.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

## Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Invalid package.json or failed install | Read and repair source; report dependency failure only to its requester. |
| Missing/corrupt remote source | Return source-integrity failure; no empty-template success. |
| Warm app role failed | Keep source-ready and file operations usable. |
| Cold source materialization interrupted | Reconcile owned staging/marker, never overwrite an existing uncertain tree. |

## Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/sandbox-hydration.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-only-preparation.runtime.test.ts
```

## Verification discipline

The commands above are focused starting selectors under the current package scripts, not permission to claim an absent/new test exists or passed. Paths explicitly introduced by this task are new owners; verify runner discovery, record actual nonzero cases, and update the selector if extraction changes it. Run focused/affected checks during development, then affected package typechecks, architecture checks when boundaries change, and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; 504 owns hosted execution/recovery acceptance and 490 owns source/release acceptance. No full cloud run after every edit.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

## Acceptance criteria

- [ ] The Goal is implemented through the named authoritative path; each locked decision has a named assertion or explicit acceptance handoff.
- [ ] Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

## Completion report

Record **Implemented; Engineering evidence** (authoritative path, atomic/race/retry model, configuration ownership, applicable rules and proofs, shortcuts rejected); **Research** (exact pinned version, official source and implementation consequence); **Tests** (commands, selectors, discovered cases, candidate and actual result); **Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with exact safe next action). Update 493's case ledger and the queue only after evidence supports completion.

## Documentation impact

- docs/architecture.md
- docs/agent-interface.md
- docs/local-development.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

## Stop condition / non-goals

Stop at source/runtime separation. 480 removes DB recovery, 481 changes durable source selection and 483 simplifies checkpoint.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

