# Task 504 — Accept continued development after execution and runtime failures

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 490,501–503; execute after 490, before 324.

## Task-size gate

Acceptance/audit task; no broad implementation is authorized.
Preserve completed 450 and subsequent concurrent work. Read the current branch before editing. The parent authorizes replacement of the old workspace ownership invariant; it does not authorize weakening Project isolation, stale-writer protection or exact release publication.

## Goal

Prove agents can continue developing after command and optional-runtime failures on the final deployed candidate.

## Why now / dependency

Previous coverage proved fences remained closed without proving normal development could resume. Logging, source durability and command resumption need a coherent final candidate.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), [debugging.md](../docs/debugging.md), and the specific documents in Documentation impact. Follow [external-dependency-research.md](../docs/external-dependency-research.md) for native/provider behavior; do not load unrelated frontend rules for a native-only task.

## Current implementation / starting map

- tests/cloud/
- apps/platform/tests/runtime/native/command-lifecycle.runtime.test.ts — new owner introduced by 495
- apps/platform/tests/runtime/native/source-recovery.runtime.test.ts — new owner introduced by 501
- tasks/493-agent-workspace-reliability-plan.md

**Known-good pattern:** Reuse existing cloud preflight, world-scoped ownership, auth fixture and diagnostics-before-cleanup. 490's source acceptance is complementary; 434 retains its separate native browser/image-host proof.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Engineering-quality preflight

- **Authority/state:** trace public input → service → runtime owner → native/provider effect → evidence. Identify trusted Project/execution/generation and the atomic admission/publication point; no source file or log grants authority.
- **Race/retry:** record duplicate arrival, request loss, process exit versus cancellation, DO restart and physical replacement outcomes relevant to this Goal. Identify what can be safely inspected/repeated and what must not be relaunched.
- **Trust:** separate platform control metadata, customer-controlled argv/files/logs, bounded authorized output and secrets. Retain original useful causes through 450–470's diagnostic owners; cleanup/sink errors cannot replace the primary failure.
- **Configuration:** public IDs/status/cursors/bounds belong to contracts; resource byte/count/retention allocations to QuotaPolicy; wait/lifetime/backoff timing to RuntimeConfig; provider environment/bindings to existing configuration projection. Use no competing literals or new env knobs without a concrete need.
- **Applicable rules → owner → proof:** shared public shapes use packages/contracts/src/workspace.ts and actual service/transport consumers; native execution uses sandbox/native-* with real native proof where lifecycle is material; error fidelity uses existing errors/observability owners with retained-cause and secret-exclusion assertions. If a dashboard consumer changes, use its existing Query keys and shared status schema, with truthful unknown/error UI; do not add a Form or UI framework for fieldless actions.

## Locked decisions / invariants

- This is acceptance, not broad implementation. Route a failure to its smallest owner, correct it, then rerun the affected journey and the final required gates.
- Record actual Worker/image/schema/config revision, operation/execution correlation, test identity, saved revision and exact cleanup. Unknown, failed, unrun or host-deferred evidence never becomes pass.
- Use one owned development fixture for connected command/source journeys where safe. Reuse identical observations from 490 only for the same fresh candidate and exact asserted behavior; do not rerun a full unrelated cloud suite per task.
- Prove no operator ledger mutation or Project deletion was needed to resume. Intentional provider-loss fixtures are separately attributed and never performed against customer Projects.
- No ad hoc benchmark, timeout increase, retry loop, skipped assertion or unconditional reset to make the journey pass. Capture first failing boundary and preserve bounded diagnostic evidence.
- The source-only/design replacement is complete only after obsolete runtime code/resources/docs are absent. Keep private secrets/raw source out of generic telemetry; prove useful cause survives.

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

Select the real cloud command from docs/testing.md and current scripts (do not invent a new runner). Required assertions include a previous command remaining uncertain while a later safe local operation succeeds, no duplicate launch after response loss, saved source accessible with broken roles, and successful exact-source deployment without browser success.

## Implementation playbook

### Milestone 1 — Prepare one explicit case/evidence ledger

**Deliverable / implementation:** Map 493's required cases to existing/extended tests. Confirm all implementation dependencies, native/cloud prerequisites and exact candidate before paid runs; list any independent host limitation.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 2 — Execute the connected failure journeys

**Deliverable / implementation:** Cover nonzero exit, timeout, cancelled/unknown command, lost start/finish response, invalid path, broken dependency/config, dev/semantic identity failure, DO restart and physical replacement. After each applicable failure read/edit/save and execute a new command.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

### Milestone 3 — Reconcile integrated acceptance and cleanup

**Deliverable / implementation:** Confirm autosave during held commands, recovery of exact saved bytes, deployment from pin without a healthy local app, stale writer denial, unauthorized access rejection and bounded resources. Run final deterministic gate once on clean candidate and finish exact owned cleanup.

**Touch points:** the corresponding starting owners above; record the actual exports in completion evidence. **Validate before continuing:** run the focused owner test and relevant rejection/race case from the table below. Fix a red boundary before adding the next milestone; do not accumulate speculative changes.

## Mandatory case ledger

Every row requires an exact test/observation, candidate, original failure, resulting command/local-activity/save state and cleanup reference. Native/Worker fault injection proves controlled ambiguity; hosted normal behavior proves actual provider integration. Do not label injected SDK errors as real provider outages. Reuse one connected fixture when independent assertions remain observable.

| ID | Minimum sequence and required assertion | Proof boundary |
| --- | --- | --- |
| 504-A | Command writes a file then exits nonzero; read/edit it, observe autosave, run another command. No rollback claim or global recovery fence. | Real native execution and one hosted continuation |
| 504-B | Command times out; confirm scoped local termination, retain partial output/edits and truthful timeout; next command succeeds without manual repair. | Native process tree/cancellation plus hosted timeout continuation |
| 504-C | Lose start response while command continues; discover its exact identity, inspect/wait and prove one launch. Lose terminal response; recover the recorded result. | Worker transport fault injection over real native execution |
| 504-D | Cancel running command, cancel again, race natural exit, attempt cross-Project cancellation. No wrong PID/generation signal; exact terminal result and authorization. | Native plus service/REST/MCP contract evidence |
| 504-E | Submit invalid path/argument before effects; next valid read/edit works. No retained mutation owner from validation failure. | Native admission path |
| 504-F | Break package/config and stop dev/semantic role; inspect source/logs, correct files and save without dependency/role readiness. Original parsing/read/identity cause remains observable. | Native role/source path and hosted normal correction |
| 504-G | Evict only the DO while compute survives; preserve live newer files and reconcile running execution. Do not restore from R2 or relaunch the command. | Actual same-container/native generation evidence |
| 504-H | Confirm physical container destruction after a save; old execution becomes interrupted, new generation restores exact saved files, and editing/exec resume. | Real hosted container replacement; share exact 490-B evidence |
| 504-I | Prevent a newer save, then lose compute; restore last confirmed revision with possible-unsaved-loss evidence. Recover provider access and continue saving; no sticky continuity fence. | Controlled save failure plus real generation replacement |
| 504-J | Preserve completed edits while a later command stays running; no foreground lock starvation, false atomic tree guarantee or duplicate revision. | Real native concurrent capture and hosted publication; share 490 |
| 504-K | Before intentional unhealthy-runtime replacement preserve accessible newer source. Failed preservation refuses destruction with a concrete retriable action; repair cause and retry ordinary recovery successfully. | Native replacement/stop evidence, including stale writer denial |
| 504-L | Download saved source and deploy its exact checkpoint pin while optional dev/browser checks fail. Retain production health/activation checks and original failure evidence. | Real R2/deployment path; share matching 490 release evidence |
| 504-M | Resume a conversation using current tool discovery/guidance; inspect an in-progress execution and save state without a guide receipt or mandatory preview. | Protocol content-only/structured proof plus actual supported-host smoke where available; record host deferrals explicitly |
| 504-N | Inspect running/retired resources, logs and deadlines: bounded retained executions/output, no dormant old coordinator/maintenance/snapshot resource, no autosave cold wake or forever-idle extension. | Actual 492/489 inventory plus alarm/native evidence |

Run destructive/provider-loss cases only on the exact owned development fixture. An unreachable provider can temporarily prevent progress; acceptance must show recovery after the injected cause is removed, not claim availability during every outage.

## Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Acceptance uncovers product defect | File a bounded follow-up, retain failing evidence and rerun after fix; do not reopen unrelated completed tasks. |
| Cloud/host prerequisites absent | Explicitly unrun and blocking for claims requiring them; no local substitution. |
| Diagnostic sink or cleanup fails | Preserve primary failure and exact cleanup state; no clean completion claim. |
| Saved revision differs from intended source | Stop publication claim, investigate source lineage; do not accept a merely healthy page. |

## Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm check
# Run the existing documented cloud runner with the final selected command/source journeys;
# record the exact selector and nonzero discovery before execution.
```

## Verification discipline

The commands above are focused starting selectors under the current package scripts, not permission to claim an absent/new test exists or passed. Paths explicitly introduced by this task are new owners; verify runner discovery, record actual nonzero cases, and update the selector if extraction changes it. Run focused/affected checks during development, then affected package typechecks, architecture checks when boundaries change, and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; 504 owns hosted execution/recovery acceptance and 490 owns source/release acceptance. No full cloud run after every edit.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

## Acceptance criteria

- [ ] Every row 504-A–N has named candidate-matched evidence at its specified boundary; no required runtime/provider proof remains merely assigned to this same task.
- [ ] Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] Fresh deterministic and required hosted runtime/source checks pass. Any independent assistant-host deferral is explicit, authorized and limited to that claim; it does not waive runtime/provider proof or 434.
- [ ] Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

## Completion report

Record **Implemented; Engineering evidence** (authoritative path, atomic/race/retry model, configuration ownership, applicable rules and proofs, shortcuts rejected); **Research** (exact pinned version, official source and implementation consequence); **Tests** (commands, selectors, discovered cases, candidate and actual result); **Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with exact safe next action). Update 493's case ledger and the queue only after evidence supports completion.

## Documentation impact

- docs/beta-defect-runbook.md
- tasks/README.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

## Stop condition / non-goals

Stop when evidence, clean resources and all applicable gates certify this candidate. Resume 324; do not silently complete 434 or model-host proof that was not run.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

