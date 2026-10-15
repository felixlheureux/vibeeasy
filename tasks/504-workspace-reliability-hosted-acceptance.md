# Task 504 — Accept continued development after execution and runtime failures

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
**Priority:** P0
**Depends on:** [490](490-source-autosave-hosted-acceptance.md)
**Open questions:** none

## Goal

Prove agents can continue developing after command and optional-runtime failures on the final deployed candidate.

### Why now / dependency

Previous coverage proved fences remained closed without proving normal development could resume. Logging, source durability and command resumption need a coherent final candidate.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop when evidence, clean resources and all applicable gates certify this candidate. Next is 517, followed by 518/523/524/525 before 324; do not silently complete 434 or model-host proof that was not run.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 490,501–503; execute after 490, then 517/518/523/524/525 before 324.

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- tests/cloud/
- apps/platform/tests/runtime/native/command-lifecycle.runtime.test.ts — new owner introduced by 495
- apps/platform/tests/runtime/native/source-recovery.runtime.test.ts — new owner introduced by 501
- tasks/493-agent-workspace-reliability-plan.md

**Known-good pattern:** Reuse existing cloud preflight, world-scoped ownership, auth fixture and diagnostics-before-cleanup. 490's source acceptance is complementary; 434 retains its separate native browser/image-host proof.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- This is acceptance, not broad implementation. Route a failure to its smallest owner, correct it, then rerun the affected journey and the final required gates.
- Record actual Worker/image/schema/config revision, operation/execution correlation, test identity, saved revision and exact cleanup. Unknown, failed, unrun or host-deferred evidence never becomes pass.
- Use one owned development fixture for connected command/source journeys where safe. Reuse identical observations from 490 only for the same fresh candidate and exact asserted behavior; do not rerun a full unrelated cloud suite per task.
- Prove no operator ledger mutation or Project deletion was needed to resume. Intentional provider-loss fixtures are separately attributed and never performed against customer Projects.
- No ad hoc benchmark, timeout increase, retry loop, skipped assertion or unconditional reset to make the journey pass. Capture first failing boundary and preserve bounded diagnostic evidence.
- The source-only/design replacement is complete only after obsolete runtime code/resources/docs are absent. Keep private secrets/raw source out of generic telemetry; prove useful cause survives.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Select the real cloud command from docs/testing.md and current scripts (do not invent a new runner). Required assertions include a previous command remaining uncertain while a later safe local operation succeeds, no duplicate launch after response loss, saved source accessible with broken roles, and successful exact-source deployment without browser success.

### Mandatory case ledger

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
| 504-O | Bound CPU/output/disk pressure while editing/capturing. Observe save progress or classified bounded failure, retain last save/time and repair through normal tools; no permanent lock or unbounded staging/log growth. | Disposable real native fixtures plus one bounded hosted save-pressure journey; exact owned cleanup |
| 504-P | Parent exits while a child or setsid descendant writes; exercise cancellation and owner restart using 526's actual mechanism. No false filesystem-wide settlement, duplicate launch or successor signal; demonstrate supported continuation. | Pinned native hard-case proof from 526 repeated against integrated runner; exact provider-dependent observations |
| 504-Q | After 529 local acceptance and 489 rollout, execute one bounded edit → held command → busy submission → cursor inspection → save → idle retirement journey on the owned development Project. Record namespace/class/method request counts, effective wait/observer/refresh policy, active duration and SDK/alarm attribution; verify zero retired-owner traffic and no recurring application requests after cold settlement. Compare against the causal ledger, not a fabricated invoice baseline. Preserve all source/unknown/cause guarantees. | Existing hosted journey and Cloudflare namespace metrics plus bounded application evidence; exact candidate/image/config, time window, sampling/lag limitations and cleanup. |

Run destructive/provider-loss cases only on the exact owned development fixture. An unreachable provider can temporarily prevent progress; acceptance must show recovery after the injected cause is removed, not claim availability during every outage.

### Hosted request-budget evidence

504-Q is a preassigned gate from [529](529-workspace-request-budget-acceptance.md), using the same authorized development fixture rather than a load campaign. First inspect current namespace metrics and exact serving configuration. Bound the observation window in the harness using the largest applicable effective deadline and analytics availability; never infer idle from a missing/sampled event. Use exact call-boundary evidence for method attribution when aggregate analytics cannot provide it. Record platform redelivery separately from application retries. No current billing credentials, old deployed baseline or guaranteed savings are assumed; unavailable required provider evidence keeps this gate unpassed. Reconcile failures at the owning task without weakening bounds or resetting unrelated resources.

### Required connected continuation and pressure matrix

For ordinary nonzero exit, settled timeout/cancellation, lost response, optional-role failure, DO restart with surviving compute, confirmed physical loss, and bounded CPU/output/disk exhaustion, record the exact next action and complete **inspect → read → repair → exec → save** where source remains accessible. Known physical loss recovers the last verified saved bytes and reports the unsaved window. Uncertain live writers use 526's supported reconciliation/replacement path; a PID absence, expiry or manual DO-ledger edit is not settlement. Verify no duplicate native/provider effect, no automatic production release and bounded retained output/staging. Include a command that modifies package.json and lockfile across capture: exact saved bytes are not a claim that checks passed. No acceptance row closes solely because an expected error string appeared.

## Behavior and acceptance

- [ ] AC1: Every row 504-A–Q has named candidate-matched evidence at its specified boundary; no required runtime/provider proof remains merely assigned to this same task.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Fresh deterministic and required hosted runtime/source checks pass. Any independent assistant-host deferral is explicit, authorized and limited to that claim; it does not waive runtime/provider proof or 434.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Acceptance uncovers product defect | File a bounded follow-up, retain failing evidence and rerun after fix; do not reopen unrelated completed tasks. |
| Cloud/host prerequisites absent | Explicitly unrun and blocking for claims requiring them; no local substitution. |
| Diagnostic sink or cleanup fails | Preserve primary failure and exact cleanup state; no clean completion claim. |
| Saved revision differs from intended source | Stop publication claim, investigate source lineage; do not accept a merely healthy page. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Prepare one explicit case/evidence ledger

**Deliverable / implementation:** Map 493's required cases to existing/extended tests. Confirm all implementation dependencies, native/cloud prerequisites and exact candidate before paid runs; list any independent host limitation.

### Milestone 2 — Execute the connected failure journeys

**Deliverable / implementation:** Cover nonzero exit, timeout, cancelled/unknown command, lost start/finish response, invalid path, broken dependency/config, dev/semantic identity failure, DO restart and physical replacement. After each applicable failure read/edit/save and execute a new command.

### Milestone 3 — Reconcile integrated acceptance and cleanup

**Deliverable / implementation:** Confirm autosave during held commands, recovery of exact saved bytes, deployment from pin without a healthy local app, stale writer denial, unauthorized access rejection and bounded resources. Run final deterministic gate once on clean candidate and finish exact owned cleanup.

## Removal and documentation

### Documentation impact

- docs/beta-defect-runbook.md
- tasks/README.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm check
# Run the existing documented cloud runner with the final selected command/source journeys;
# record the exact selector and nonzero discovery before execution.
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`504-workspace-reliability-hosted-acceptance`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

