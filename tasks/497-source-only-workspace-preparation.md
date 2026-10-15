# Task 497 — Open and edit source without preparing the application runtime

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [496](496-single-owner-workspace-admission.md)
**Open questions:** none

## Goal

Allow cold source access and source repair without successful dependency or application-runtime preparation.

### Why now / dependency

prepare sets needsDependencies on a cold source operation whenever a developmentDbRecovery callback exists; ordinary file operations can depend on install/DB health.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at source/runtime separation. 480 removes DB recovery, 481 changes durable source selection and 483 simplifies checkpoint.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 496. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/ide-runtime.ts
- apps/platform/src/sandbox/ide-service.ts
- apps/platform/src/ide/workspace-source.ts

**Known-good pattern:** Reuse the existing verified source restore/materialization and dependency fingerprint helpers; separate their invocation instead of adding a second hydrator.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Split source availability from dependency preparation and application-role startup. read/list/write/edit must not install packages, restore/import/migrate D1, launch semantic/dev roles or require their readiness.
- Before 481, select the exact current checkpoint source through its existing integrity owner; after 481, consume latest saved source. Do not invent template fallback for missing/corrupt persisted source.
- Expose source-ready separately from dependency/application readiness. A prepared-source marker must not falsely claim node_modules, DB or dev readiness.
- Explicit ensure/command prerequisites may install dependencies using current fingerprints; a failed install leaves files readable and editable. Runtime configuration/migration errors cannot invalidate already verified source.
- Keep ensure default start_development_process:false and explicit on-demand local app startup. Hosted preview is removed by 505; do not restore it or remove database capability enforcement.

### Short database lifetimes

Use the connected owner delivered by [519–522](522-retire-custom-postgres-client.md). Perform authorization/claim in a short SQL scope, close it before waiting for runtime admission, native execution, capture or R2 I/O, and open a fresh short scope for reconciliation/publication. Carry only server-constructed immutable IDs/capabilities/epochs; recheck membership where required and generation/intent predicates at the durable mutation. Neither a live Database handle nor a carried authorization result is permission to commit stale work. Prove a held native/provider response retains no SQL client/transaction and a changed membership/generation cannot publish.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Assert absence of package install, DB mutation and role startup at the actual source preparation boundary, plus real native file repair. A mock-only no-call assertion does not prove native hydration fidelity.

## Behavior and acceptance

- [ ] AC1: Cold source read/list/write/edit works without dependencies, D1 migration or application-role readiness; failed preparation leaves verified files available for repair without template fallback. Every locked decision and named milestone remains required.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Invalid package.json or failed install | Read and repair source; report dependency failure only to its requester. |
| Missing/corrupt remote source | Return source-integrity failure; no empty-template success. |
| Warm app role failed | Keep source-ready and file operations usable. |
| Cold source materialization interrupted | Reconcile owned staging/marker, never overwrite an existing uncertain tree. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Separate preparation capabilities and markers

**Deliverable / implementation:** Factor the existing prepare path into verified source availability and explicit runtime preparation; assign separate readiness facts and preserve physical generation.

### Milestone 2 — Rewire ordinary file operations

**Deliverable / implementation:** Route read/list/write/edit to source preparation only; keep dependency/DB/role preparation with actual consumers. Remove cold-read recovery-callback coupling.

### Milestone 3 — Prove repair after broken configuration

**Deliverable / implementation:** Use an invalid package/lock/config and failing install/migration to prove source reads and a corrective edit still work without calling the failing prerequisite again.

## Removal and documentation

### Documentation impact

- docs/architecture.md
- docs/agent-interface.md
- docs/local-development.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/sandbox-hydration.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-only-preparation.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`497-source-only-workspace-preparation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

