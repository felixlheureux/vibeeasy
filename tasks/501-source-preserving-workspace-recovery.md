# Task 501 — Recover development without manual coordinator surgery

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 481 and 494–499; execute immediately after 481, before 482. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

## Task-size gate

One executable outcome across the tightly coupled owners listed below, at most three milestones and one primary failure model. Re-run the TEMPLATE.md sizing gate before coding; target one reviewable agent-sized diff. If current caller inventory makes this several independently mergeable outcomes, split before assignment rather than add milestones or a generic framework.
Preserve completed 450 and subsequent concurrent work. Read the current branch before editing. The parent authorizes replacement of the old workspace ownership invariant; it does not authorize weakening Project isolation, stale-writer protection or exact release publication.

## Goal

Resume a Project after execution uncertainty or runtime replacement without manually editing coordination storage.

## Why now / dependency

The old recovery path only handles no-native owners, and sticky continuity risk can prevent opening verified source after compute loss. 481 alone changes source restore, not command/lifecycle reconciliation.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), [debugging.md](../docs/debugging.md), and the specific documents in Documentation impact. Follow [external-dependency-research.md](../docs/external-dependency-research.md) for native/provider behavior; do not load unrelated frontend rules for a native-only task.

## Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/source-continuity.ts
- apps/platform/src/ide/runtime.ts
- 481's verified source materializer — follow its actual extracted path from sandbox/workspace.ts; do not create a second restore implementation

**Known-good pattern:** Use 494/495 execution evidence, 496's sole runtime admission and 481's verified latest-source materializer. Reuse the attributed destruction owner and save publication ledger; never use the old effect fence.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Engineering-quality preflight

- **Authority/state:** trace public input → service → runtime owner → native/provider effect → evidence. Identify trusted Project/execution/generation and the atomic admission/publication point; no source file or log grants authority.
- **Race/retry:** record duplicate arrival, request loss, process exit versus cancellation, DO restart and physical replacement outcomes relevant to this Goal. Identify what can be safely inspected/repeated and what must not be relaunched.
- **Trust:** separate platform control metadata, customer-controlled argv/files/logs, bounded authorized output and secrets. Retain original useful causes through 450–470's diagnostic owners; cleanup/sink errors cannot replace the primary failure.
- **Configuration:** public IDs/status/cursors/bounds belong to contracts; resource byte/count/retention allocations to QuotaPolicy; wait/lifetime/backoff timing to RuntimeConfig; provider environment/bindings to existing configuration projection. Use no competing literals or new env knobs without a concrete need.
- **Applicable rules → owner → proof:** shared public shapes use packages/contracts/src/workspace.ts and actual service/transport consumers; native execution uses sandbox/native-* with real native proof where lifecycle is material; error fidelity uses existing errors/observability owners with retained-cause and secret-exclusion assertions. If a dashboard consumer changes, use its existing Query keys and shared status schema, with truthful unknown/error UI; do not add a Form or UI framework for fieldless actions.

## Locked decisions / invariants

- Reconcile the exact execution and current physical generation. A terminal failed command with known local settlement releases foreground admission without claiming its external effects succeeded or never occurred.
- DO eviction with surviving compute preserves the current files/processes and reconciles ownership; it is not permission to restore. Confirmed physical replacement marks old executions interrupted and restores through 481.
- Before intentional replacement of an unhealthy live runtime, block new conflicting mutations, capture/flush accessible newer source, fence old publication and confirm old compute stopped. A failed observation or a missing process alone does not authorize deletion.
- If newer live bytes cannot be preserved, return precise source-pending/loss-risk evidence and an ordinary supported inspection/export or explicit authorized destructive fallback. Never clear private ledgers by hand, silently discard known recoverable bytes or permanently fence genuinely fresh verified source.
- Keep saved-source inspection/download available independently. Report recovered revision, last confirmed save and possibly unsaved work separately from old command outcome; do not fabricate rollback or source-loss certainty.
- Source capture failure, remote-store outage, invalid manifest and process-control failure remain distinguishable. A provider outage may prevent recovery; it must not become an unexplained permanent internal state after the provider recovers.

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

Native evidence must cover files written before failure, continued valid edits and exact R2 revision recovery. Use deterministic injection for lost receipts and real owned compute replacement for physical-stop claims. No customer Project is reset to manufacture evidence.

## Implementation playbook

### Milestone 1 — Implement bounded execution reconciliation

**Deliverable / implementation:** Use exact receipts/generation to settle local ownership. Preserve uncertain external-effect history without replay and avoid polling another Project or unknown PID.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 2 — Connect safe runtime replacement to source recovery

**Deliverable / implementation:** Use the existing destruction capability with attributed reason and 481's restore. Persist phase/target before effects; inspect after lost responses. Never overwrite a surviving live tree; freeze admission only for the actual transition.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 3 — Prove continuation instead of deletion

**Deliverable / implementation:** Run the incident-shaped timeout and supervisor-identity failures, then read/edit/save/run another command. Cover live DO restart, confirmed replacement, failed preservation, stale old save completion and lost destruction/restore reply.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

## Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Command outcome unknown but local execution settled | Resume new work; previous command remains inspect-first for replay. |
| Live runtime still has accessible unsaved source | Preserve and publish it before intentional destruction; save failure prevents that destruction. |
| Container already lost | Restore latest verified save, expose possible unsaved loss and permit editing. |
| Observation or destroy response lost | Reconcile same transition; do not issue another destructive action or assume stopped. |
| Remote source corrupt/unavailable | Specific source failure with diagnostics; no older/template fallback falsely presented as latest. |

## Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/workspace-admission.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-recovery.runtime.test.ts tests/runtime/native/command-lifecycle.runtime.test.ts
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

- AGENTS.md
- docs/architecture.md
- docs/debugging.md
- docs/agent-interface.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

## Stop condition / non-goals

Stop only when ordinary source operations/ensure perform documented reconciliation after transient failure and a blocked preservation attempt can be retried through that same supported path. Never make manual DO edits or Project deletion normal recovery. If an exceptional destructive fallback needs a missing public action, split and queue that exact prerequisite before 489; this task cannot claim recovery complete by leaving an unimplemented action in an error message.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

