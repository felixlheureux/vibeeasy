# Task 503 — Remove retired workspace coordination resources and instructions

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [491](491-remove-development-db-snapshot-capability.md)
**Open questions:** none

## Goal

Remove the retired workspace coordinator and maintenance resources and obsolete architectural instructions.

### Why now / dependency

496 removes the old coordinator authority and 477/487 move maintenance into ProjectSandbox. Old bindings, namespace state, generated types, tests and documents must not remain as a dormant second architecture.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at complete retired-owner removal and exact reset handoff. Do not delete the active source store, ProjectSandbox or production resources outside 492's scoped development reset.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 487–488 and 491; execute after 491, before 529 local request-budget acceptance and then 492. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/index.ts
- apps/platform/src/env.ts
- apps/platform/scripts/wrangler-config.ts
- packages/config/src/contract.ts
- packages/config/src/project-sandbox.ts
- infra/modules/cloudflare-platform/main.tf
- infra/environments/development/main.tf

**Known-good pattern:** Reuse 491/492's exact resource inventory/reset ownership and existing generated config/types checks; removal follows last caller, not a compatibility bridge.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Verify 496 and 487 already removed PROJECT_COORDINATOR/ProjectCoordinator and PROJECT_MAINTENANCE/ProjectMaintenance consumers, exports, active binding/config and generated types at their caller cutovers. Finish residual declarations/docs and prepare actual development namespace/state retirement for 492; do not defer broken active configuration until this task.
- Use the actual pinned Wrangler/OpenTofu DO lifecycle mechanism; do not guess namespace deletion/migration syntax or remove the still-required ProjectSandbox namespace. Distinguish application binding removal from provider resource/state retirement.
- Delete obsolete dedicated recovery/lease/maintenance feature instructions and task-history copies; repair active links and checkers. Preserve unrelated completed task evidence, current diagnostics, command receipts, source revision pinning and production deployment reconciliation.
- No legacy forwarding class, empty namespace, reserved binding, archived instructions, data importer or dual mode remains. 492 may reset the whole VibeEasy development environment under existing authorization.
- Prepare exact resource retirement/recreation inventory for 492 and retain execution receipts there. No production environment deletion and no provider-wide wildcard cleanup.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Check provider-supported namespace retirement and generated Wrangler/OpenTofu ownership; binding removal alone is not resource deletion.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Use actual generated projections and applicable config tests; a text search alone is not provider retirement proof. 492 owns real deletion/recreation receipts and 489 the deployed configuration.

## Behavior and acceptance

- [ ] AC1: Retired coordinator/maintenance code, active configuration and obsolete instructions are absent; 492 receives an exact attributed provider-retirement inventory without deleting current ProjectSandbox or production resources. Every locked decision and named milestone remains required.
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
| A live caller remains | Move it through its owning task before removal; do not create a shim. |
| Namespace/config removal succeeds but resource retirement unconfirmed | Record unresolved exact resource; 492 must reconcile before claiming clean cutover. |
| Generated config recreates retired binding | Fail the projection/absence check. |
| Resource identity belongs to another environment | Reject cleanup; no broad account reset. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Remove retired code/config references

**Deliverable / implementation:** Re-read final callers and generated-config owners; remove old exports/bindings/types and obsolete tests with a replacement assertion map to 496/477/487.

### Milestone 2 — Reconcile infrastructure and documentation

**Deliverable / implementation:** Define provider-supported retirement and clean recreation steps for exact dev resources. Delete obsolete docs/task copies and repair links/architecture checks; keep one implemented ownership model.

### Milestone 3 — Validate absence and reset manifest

**Deliverable / implementation:** Generate/check local/types/deploy projections, scan imports/symbols/docs and verify no active old resource owner remains. Hand the exact ordered inventory to 492.

## Removal and documentation

### Documentation impact

- AGENTS.md
- docs/architecture.md
- docs/code-architecture.md
- docs/platform-infrastructure.md
- docs/local-development.md
- docs/debugging.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform types:check
corepack pnpm check:architecture
corepack pnpm docs:check
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`503-retired-workspace-coordination-removal`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.
