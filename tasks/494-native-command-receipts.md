# Task 494 — Record native command lifecycle independently of application success

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 470. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

## Task-size gate

One executable outcome across the tightly coupled owners listed below, at most three milestones and one primary failure model. Re-run the TEMPLATE.md sizing gate before coding; target one reviewable agent-sized diff. If current caller inventory makes this several independently mergeable outcomes, split before assignment rather than add milestones or a generic framework.
Preserve completed 450 and subsequent concurrent work. Read the current branch before editing. The parent authorizes replacement of the old workspace ownership invariant; it does not authorize weakening Project isolation, stale-writer protection or exact release publication.

## Goal

Persist an inspectable native command receipt without confusing a failed command with an unsettled local writer.

## Why now / dependency

Foreground commands currently emit one reply without a stable inspectable execution record. timedOut always forces unknown, while native admission records only a broad durable effect.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), [debugging.md](../docs/debugging.md), and the specific documents in Documentation impact. Follow [external-dependency-research.md](../docs/external-dependency-research.md) for native/provider behavior; do not load unrelated frontend rules for a native-only task.

## Current implementation / starting map

- apps/platform/sandbox-native/process-supervisor.mjs
- apps/platform/src/sandbox/native-io.ts
- apps/platform/src/sandbox/project-sandbox.ts

**Known-good pattern:** Reuse bounded native streams, atomic rename and guarded cancellation in native-process.ts/native-exec.ts; retain the captured originating exception.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Engineering-quality preflight

- **Authority/state:** trace public input → service → runtime owner → native/provider effect → evidence. Identify trusted Project/execution/generation and the atomic admission/publication point; no source file or log grants authority.
- **Race/retry:** record duplicate arrival, request loss, process exit versus cancellation, DO restart and physical replacement outcomes relevant to this Goal. Identify what can be safely inspected/repeated and what must not be relaunched.
- **Trust:** separate platform control metadata, customer-controlled argv/files/logs, bounded authorized output and secrets. Retain original useful causes through 450–470's diagnostic owners; cleanup/sink errors cannot replace the primary failure.
- **Configuration:** public IDs/status/cursors/bounds belong to contracts; resource byte/count/retention allocations to QuotaPolicy; wait/lifetime/backoff timing to RuntimeConfig; provider environment/bindings to existing configuration projection. Use no competing literals or new env knobs without a concrete need.
- **Applicable rules → owner → proof:** shared public shapes use packages/contracts/src/workspace.ts and actual service/transport consumers; native execution uses sandbox/native-* with real native proof where lifecycle is material; error fidelity uses existing errors/observability owners with retained-cause and secret-exclusion assertions. If a dashboard consumer changes, use its existing Query keys and shared status schema, with truthful unknown/error UI; do not add a Form or UI framework for fieldless actions.

## Locked decisions / invariants

- Mint execution identity before launch in trusted runtime state and correlate request/operation/generation. Store bounded per-execution output and lifecycle receipts outside Project source; customer-writable files are evidence, never authorization.
- Represent command exit/timeout/cancellation independently of observed local activity. Do not promote a timeout to success; do not claim that a known exit establishes completion of arbitrary network side effects.
- Write terminal receipts atomically, with exit/signal/reason and timestamps. Preserve terminal evidence if the response is lost. Missing, malformed or truncated evidence remains explicit unknown; never fabricate success from a missing PID.
- Keep existing synchronous consumers working through the same runner until 495/499 consume its new capabilities. Do not add a second command executor or change release behavior.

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

Use actual native processes for exit/pipe/process-group claims; synthetic ports may inject lost transport after a real receipt. Assert partial stdout/stderr and changed file bytes survive a terminal failure.

## Implementation playbook

### Milestone 1 — Record launch and terminal evidence

**Deliverable / implementation:** Introduce the narrow receipt type and execution directory. Thread the platform identity through runCommand and supervise; capture a terminal receipt before emitting the result. Preserve bounded stdout/stderr, truncation and actual exit information.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 2 — Classify timeout and settlement separately

**Deliverable / implementation:** Keep process-group TERM/KILL cleanup and guarded native handles. Report observed scoped settlement independently from command outcome; retain uncertainty for pipe/observation failures or known escaped descendants. Do not infer quiescence from receiverSettled.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 3 — Prove receipt survival and fidelity

**Deliverable / implementation:** Extend native execution fixtures for lost reply after receipt publication, timeout, nonzero exit and malformed receipts; preserve the meaningful escaped-descendant regression without requiring permanent Project fencing.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

## Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Launch rejected before process exists | Return not_started with actual cause; no phantom running execution. |
| Timeout with observed group cleanup | Persist timed_out and scoped settlement; file changes remain eligible for saving. |
| Helper/stream fails before terminal evidence | Persist or expose unknown and the last observed phase; do not lose earlier logs or replay. |
| Receipt bytes forged or exceed bounds | Reject as untrusted evidence; retain trusted Project/execution identity. |

## Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/native-exec.test.ts src/sandbox/native-error.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/io.runtime.test.ts tests/runtime/native/cancellation.runtime.test.ts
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

- docs/code-architecture.md
- docs/agent-interface.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

## Stop condition / non-goals

Stop at native receipt production and correct classification. Public asynchronous tools belong to 499; ownership replacement belongs to 496.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

