# Task 414 — Preserve Working Source During Lease Recovery

**Status:** Complete locally — 2026-10-12. Proven no-native bookkeeping recovery preserves disk; native uncertainty uses the required explicit blocked fallback. Hosted integrated proof remains with 416. **Priority:** P0. **Parent:** [412](412-source-integrity-recovery-plan.md). **After:** [413](413-project-lease-completion-reconciliation.md). **Next:** [415](415-checkpoint-source-continuity.md).

## Task-size gate

One outcome: application-level lease recovery cannot automatically discard an extant, potentially newer checkout/local D1 merely because completion bookkeeping is uncertain. Existing coordinator recovery and native receiver are the two coupled owners; two milestones and one stale-owner recovery model. No new backup architecture, public restoration tool or generalized supervisor. Split if independent work exceeds this boundary; retaining data and writer exclusion are inseparable acceptance requirements.

## Engineering-quality gate

**A — actual destructive path.** `sandbox/coordinator-lease.ts` marks `needsRecycle` after expired unreleased ownership. `ProjectCoordinator.acquire/recycleSandboxIfPending` in `sandbox/coordinator.ts` calls `ProjectSandbox.recycleCompute`, which admits exact recycle identity then calls `destroyCompute({purpose:"lease_recovery"})`. `container.destroy()` discards ephemeral source; no idle checkpoint runs on this path. `native-admission.ts`, admitted effects and `ProjectSandbox.perform` govern whether old native continuations are still active. Inspect their full implementation before changing the transition.

**B — reuse.** Reuse token/epoch revocation, admitted-effect/receiver-settlement records, exact recycle identity, native role/process controls and source-generation tracking. Reuse Task413 terminal evidence to distinguish provably finished operations from merely expired ones. Ordinary `ProjectMaintenance` checkpoint-before-idle retirement stays separate. Do not introduce another locking service or treat the development server as the only possible writer.

**C — concurrency and durable state.** Freeze/revoke old admission before recovery; no new owner can write while old effects/receivers may still run. A new owner is admitted only after authoritative settlement plus the exact native recovery barrier for that runtime generation. An empty effects map or a stopped known dev role alone does not prove detached/unobserved work harmless. Recheck identity after external awaits; never hold a DO storage transaction across Container/process/network operations. Old recovery callbacks must not destroy or un-fence a newer generation.

**D — source safety and uncertainty.** For a provably settled bookkeeping-only failure, reconcile/retire the old lease without destroying the Container or resetting source. If safety cannot be established, preserve the recovery fence and files, return a typed inspection-required state and an operator next action; do not repeatedly reset compute to regain availability. If a genuinely necessary physical reset cannot preserve state safely, it must not run silently on a normal agent read/write/checkpoint: keep it blocked pending the existing explicit operator authority and durable loss-risk attribution. Never snapshot a tree while unknown writers run, bypass existing source verification, or use a manual checkpoint that accidentally queues Live. No claim that uncheckpointed bytes survive an external/provider hardware loss.

**E — provider research.** Parent412 links current DO error handling/gates and Sandbox 1.0 filesystem/DirectoryBackup behavior. Recheck pinned `@cloudflare/sandbox@1.0.0`, workerd, `execNative`, cancellation and receiver settlement. Revocation is not remote process termination; DO storage durability is not filesystem durability; 0.x overlay documentation is not this runtime. Prove which available native mechanism can establish a source-preserving quiescent recovery, rather than assuming `destroy()` is the only way or that process listings prove no old execution.

**F — state/config.** Existing coordinator/source-generation and destruction/receipt records own recovery. Use the smallest durable reason/outcome/continuity-risk extension needed to distinguish settled, pending and potentially lost state. It must survive DO recreation and be readable by Task415; no customer source bytes stored in coordinator metadata. Missing legacy evidence is unknown, not clean. No timeout increase, new sleep/retry loop, flag disabling fences, pricing or source retention change. Define pruning without using expiry as proof of safety.

**G — rules → owners → proof.** Coordinator transaction → frozen old identity/no overlapping lease. Native receiver → real effects settled and exact runtime, without disk destruction on bookkeeping-only recovery. Existing operator reset → explicit separate authority and recorded consequence. Safe errors/correlation → canonical `packages/contracts` definitions reused, no untrusted source/provider IDs in public results. Native tests → checksum/Git/local-D1 preservation and delayed old writer rejection, not mock `destroy()` counts alone. UI/Form/billing/new MCP tool are out of scope.

## Goal / why now

Task413 makes cleanup ambiguity visible; this task ensures the next operation does not resolve that ambiguity by deleting newer source. Availability must not be regained by hiding a data-loss risk.

## Required context and starting map

Read parent412, Task413 evidence, `AGENTS.md` coordinator/native/source rules, `docs/README.md`, `docs/architecture.md`, `docs/agent-interface.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md` and `docs/resource-naming.md` if creating test resources. Inspect `sandbox/{coordinator,coordinator-lease,project-sandbox,native-admission}.ts`, `ide/{coordinator-client,project-operation,lease-admission}.ts`, current `project-maintenance.ts` and existing native coordinator/lease recovery fixtures. Current source is authoritative over historical task proposals.

## Locked scope / implementation decisions

Expected changes: existing coordinator recovery admission plus ProjectSandbox receiver/recovery barrier and focused state/native tests. Choose exact small internal receipt names from current patterns. If implementation cannot prove non-destructive resumption, **safe explicit blocked recovery is required**, not an optimistic reset; document a bounded authorized operator inspection path using existing tooling without adding a UI.

Preserve legitimate clean idle retirement, unrelated build/migration Container cleanup and existing exact-owned test teardown. Do not disable all recycling globally, release every expired lease, clear effects, turn command timeout into known completion, or replace source with an older backup under a new identifier. Do not add backups per edit, a new R2 mount, Container snapshot infrastructure or GitHub synchronization. Task415 owns how a later checkpoint handles proven/uncertain continuity.

## Implementation playbook

### Milestone 1 — durable recovery classification and non-destructive admission

Use Task413 exact completion evidence and native receiver state to distinguish settled bookkeeping recovery from unresolved execution. Record the recovery decision under the existing coordinator transaction before external effects. Implement the safe settled path that retires old ownership while preserving disk; an ambiguous path stays fenced with actionable status. Preserve no-success-on-unknown and old-token rejection. Verify serialization and record format compatibility with existing DO state.

### Milestone 2 — actual native preservation and adversarial continuations

Use a disposable native Project with committed A and newer B (including tracked modification, added file and deletion). Inject release loss/expiry at the real narrow boundary; exercise successor admission with deliberately delayed old receiver/heartbeat/cleanup. Assert B bytes and Git state remain, and local D1 sentinel remains when enabled. Unsettled or unsupported recovery must block without destroy/restore or successor write. Test exact operator reset separately, with explicit loss-risk record visible to 415 and no accidental publication.

**Gate:** no false preservation claim from mocks, no overlapping old/new writer and no silent source-discard path in ordinary lease recovery.

## Failure/recovery proof and verification

Required cases: lost release before versus after commit; expired otherwise-completed lease; pending durable and native effects; old RPC after new generation; receiver/DO restart; native barrier failure; unavailable physical state; already-cold Container; concurrent recovery callers; clear idle checkpoint/retirement baseline. Combine related cases in existing tests. An already-cold filesystem cannot be claimed preserved: retain the continuity-risk state and defer save semantics to 415.

Run selected unit/pure state and real `test:worker` coordinator cases, then the existing `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation` lane with an explicit supported file/title selector (inspect scripts; nonempty selection required). DB-sensitive proof uses the existing native DB lane. Then affected typecheck, `check:architecture`, `docs:check` and fresh root `corepack pnpm check`. Task416 owns final integrated native/cloud sequence. No provider mutation in a unit test, no blanket sleep or reduced deadlines/coverage.

## Documentation impact

Update `AGENTS.md` and `docs/architecture.md` **alongside the code**: refine the former blanket expiry→recycle policy into proven-settlement/source-preserving recovery or explicit blocked uncertainty, without weakening the rule that expiry does not stop work. Document operator status and actual recovery limits in `docs/debugging.md`; no claim of fully durable writes.

## Acceptance criteria

- [x] Settled bookkeeping-only recovery preserves actual newer source/local D1 and rejects all former-owner effects.
- [x] Unknown/unsettled execution cannot trigger automatic destructive recovery, restore-over-existing or overlapping replacement work.
- [x] Exact generation/recovery identity survives retries and DO recreation; stale completion/reset cannot act on a successor.
- [x] Existing explicit reset and clean idle retirement remain distinct and attributed; no unapproved customer reset/checkpoint/release.
- [x] Durable continuity-risk evidence is available to 415; missing/legacy state never becomes invented proof of preservation.
- [x] Imported state, real native/DB checks and fresh full gate pass, with actual scope, remaining provider evidence and exact cleanup recorded.

## Stop condition / completion report

Stop at safe source-preserving or explicitly blocked **lease recovery**. No broader filesystem persistence redesign. Report old/new state transitions, native fencing proof, exact B hashes and D1 result, blocked path/operator action, supported pinned APIs, test commands and results, doc changes and `Debug residues`. Hand off the continuity evidence contract to 415. A mere warning while automatic destruction remains is not completion.

## Implementation / verification record — 2026-10-12

Authoritative path: coordinator durable revocation/effect admission → exact
ProjectSandbox recovery receiver → coordinator confirmation. State authority is
DO storage; source/local D1 remain native disk. External awaits remain outside
transactions. Recovery identities never authorize a delayed callback against a
successor. Missing legacy evidence is unknown. Docs impact: AGENTS.md,
architecture.md, agent-interface.md, code-architecture.md, configuration.md,
testing.md and debugging.md.

Pinned research: Sandbox 1.0.0, Wrangler 4.147.0, Miniflare
5.20261001.0-alpha and compatibility 2026-09-21. Current official Sandbox docs
now describe stable 1.0 as a library around native Container, while installed
Sandbox skills still distinguish 0.x stable versus 1.0 preview. Use installed
1.0 types/source and current docs, not either obsolete skill API example.
Reviewed https://developers.cloudflare.com/sandbox/files/,
https://developers.cloudflare.com/sandbox/commands/,
https://developers.cloudflare.com/sandbox/sdk/,
https://developers.cloudflare.com/changelog/,
https://developers.cloudflare.com/durable-objects/best-practices/error-handling/
and https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/.
Documented disk loss on instance stop and asynchronous DO interleaving match the
pinned code. Process-group supervision explicitly does not contain arbitrary
detached sessions. No supported native cancellation/process listing establishes
universal source-preserving termination. No new image/runtime API is assumed.

Conservative supported choice: an expired owner that durably admitted no native
receiver can pass an exact non-destructive native bookkeeping barrier. Native
participation (including a completed command/file receiver), pending effects,
missing legacy evidence or a failed barrier retains the fence and files for
operator inspection. This is the task's explicitly blocked fallback for native
work; it does not promise automatic resumption after arbitrary execution.
Ordinary clean completion and lost-after-commit release reconciliation remain
cheap and preserve disk. Recovery never calls destroy; direct attributed
lease_recovery destruction is refused, including delayed older requests.

Initial focused imported tests passed 97/97. Platform typecheck passed.
First actual DO run: 27/28 passed; the existing artificial live-owner recycle
fixture received recovery_required too early. Hypothesis: recovery classification
ran before that live owner could release. Correction: retain queued pending state
while active ownership exists; only frozen ownership enters the native barrier.
No timeout, coverage or provider behavior changes.

Next costly experiment: selected foundation native preservation test plus affected
native/PostgreSQL lease/stale-caller files. Question: do actual B bytes, Git
status/HEAD and SQLite sentinel survive supported recovery and blocked native
recovery, with stale-writer rejection and exact ownership cleanup? Pure doubles
cannot establish disk or RPC/Container behavior. Uses the existing offline local
native image and isolated PostgreSQL, no image build, cloud/customer/incident
Project. Existing unique-image Docker observer and DB teardown own cleanup.

Focused DO rerun passed 28/28. Initial native preservation test failed after
successful source/SQLite setup at fixture JSON decoding: native output stdout is
ArrayBuffer, not string. Corrected TextDecoder use; product behavior unchanged.
Its three owned Docker creations were cleaned with zero residue. Rerun the same
selected native case because this new boundary evidence falsified the fixture
assumption; no timeout increase or image rebuild.

Second native attempt reached recovery but failed at native Docker exec: the
existing two-second fixture inactivity shutdown raced intentional DO eviction.
This is the fixture's finite work ownership boundary, not slow product latency.
Use the existing holdWork primitive with the unchanged default operation budget
before eviction; do not alter inactivity/test/operation deadlines. Three owned
Docker creations again cleaned with zero residue. Reassessed after these two
expensive attempts: distinct observed fixture boundaries, no speculative provider
reset or timeout correction. Next identical selector now exercises the actual
recovery while compute has legitimate owned work retention.

Fixture reassessment: a work hold requires the exact lease token and its keepalive
is itself revoked on expiry, so it cannot retain this deliberate expired-owner
fixture. Removed the unsupported random-token hold. Pinned native Container
monitor() is available and suppresses inactivity while awaited; the synthetic
fixture uses only a teardown-owned monitor, reattached after DO eviction and
settled by exact finally destruction. No production monitor, deadline change or
writer-fencing bypass. Native DB suite observation shows the retained full
checkpoint test is actively advancing through native snapshot hashing; no
replacement run or interruption of its cleanup.

Rolling-upgrade correction: retain old admitRecycle/completeRecycle as refusal
only. The new non-destructive receiver uses distinct admitSourceRecovery /
completeSourceRecovery methods. A delayed pre-upgrade physical-reset receiver
cannot obtain permission from the new coordinator even in bookkeeping-only state.

The monitor-based fixture timed out at the unchanged 30-second Vitest clock.
Removed that unsupported retention strategy rather than increasing the clock.
Reassessed coverage: expired coordinator recreation and disk preservation belong
to the selected A/B fixture; native DO recreation belongs to the retained
stale-caller fixture, where the successor has real authoritative work retention.
The A/B fixture now keeps the native receiver active and does not evict physical
compute. Added existing nativePhase attribution around baseline/barrier/disk
inspection to distinguish any further failure. Three exact owned Docker creations
were removed by the fixture observer; no monitor/debug config remains.

Narrowed native A/B fixture passed 1/1 (four unrelated titles intentionally
unselected), 6.2 seconds of test work; all three owned Docker creations cleaned.
No monitor, work-hold workaround or native eviction remains in that proof.
Focused imported tests now pass 99/99 and updated Platform typecheck passes.
Extend the same native case with concurrent same-ticket arrivals, an explicit
expected B-content digest and rejection of old physical-reset admission; these
are affected final invariants and justify a fresh selected rerun before full gate.

Affected native DB lane passed **9/9 across both selected files** in 771.79s:
receiver rejection, F1–F5, paused old/new RPCs and both DO restarts, actual native
process settlement with blocked recovery, real PostgreSQL/lost-response source
finalization and all four retained automatic checkpoint/physical-recovery cases.
All **21 owned Docker creations** were cleaned with zero residue. No timeout or
cold-repetition reduction. This run began before the later method-name/continuity
metadata refinements; rerun affected small lease/stale-owner cases for the final
candidate, retaining unchanged broader cold-recovery evidence.

Final selected A/B fixture also passed with concurrent recovery arrivals and old
reset refusal, in 5.89s test work; three owned creations cleaned. Actual B-content
SHA-256 (tracked + added) is
`0887a1851739c59f05bcf55868463483a8173b61ef89f163d162343d608f00c6`.
The test checks that exact digest, unchanged committed A HEAD and complete dirty
Git status (tracked modification, deletion, addition), and `B database` from the
actual local SQLite sentinel, both after preserved recovery and blocked native
recovery. Git HEAD/status are equality assertions, not ordered revision claims.

Final acceptance question: does the clean final candidate preserve all repository
contracts/transports/runtime paths? Focused imported/DO/native/real-PG proof is
now green; the required fresh root gate establishes repository-wide acceptance
that a smaller selector cannot. No cloud rollout, customer/incident Project,
provider infrastructure or image build. Existing deterministic local fixture
teardown owns resources; audit diff/untracked files and Docker afterward.

Final affected native DB selector passed **5/5**, with four already-passed
unchanged cold-recovery titles explicitly unselected, in 87.75s. All **9 owned
Docker creations** cleaned with zero residue. Final imported tests passed 99/99;
final coordinator workerd proof passed 28/28. Baseline repository HEAD was
`c41c6f2d7f0527c6b999116851d32f3eb32d9cc2`, initially clean.

Debug audit removed the synthetic B/Git/SQLite console dump; exact digest and
assertions remain in the proper named native regression and this bounded record.
Existing fixed phase-name attribution uses the repository's nativePhase fixture;
it logs no source/provider data. No temporary monitor, hold workaround, bypass,
probe route, customer mutation, timeout change or debug configuration remains.
Rerun the selected native case after this cleanup; root gate continues unchanged.

Proof refinement: the fast A/B sentinel is actual SQLite in the canonical D1
persistence directory, but is not itself Wrangler-managed D1. To avoid claiming
that as provider-shaped D1 proof, extend only the existing retirement/enabled/used
native DB case after its newer unsaved automatic.txt and second real Working D1
row. Expire a bookkeeping-only owner, recreate coordinator, then assert the same
physical generation, exact unsaved source, the real generated application's two
D1 rows and no destruction before ordinary maintenance continues. Select exactly
that one existing 240-second test with its unchanged 180-second operation budget;
no install/build/image duplication in a new fixture. Cheaper SQLite/unit proof
cannot establish Wrangler/Working-D1 preservation. Existing exact R2/DB/Container
teardown remains its cleanup owner. Product code is unchanged since root gate
started; the new owning assertion gets fresh selected native proof.

Fresh root `corepack pnpm check` passed **32/32 tasks, zero cached**, in 3m41.07s.
The initial real-D1 title regex selected no tests (7 skipped), so it is **not a
pass**. Its one owned observer creation cleaned. Use the same title's semantic
regex `physically recovers.*retirement.*enabled.*true.*used.*true`, without
requiring provider-runner title punctuation; confirm exactly one test executes.
The new already-cold native case additionally proves cold continuity risk is
retained across subsequent exact recoveries/DO recreation and never wakes compute.


Final real Working-D1/source proof passed **1/1** (six unrelated titles explicitly
unselected) in 209.52s, with the unchanged 240-second test/180-second operation
budgets. It preserved newer unsaved `automatic source`, both actual Working D1
rows (including `automatic checkpoint`), the same native generation and a
`preserved` recovery receipt before the original verified automatic source+D1
checkpoint/retirement/restore path continued. All **4 owned Docker creations**
cleaned with zero residue. Final foundation selectors passed **2/2**, covering
exact B digest/Git/SQLite preservation plus actual already-cold recovery/sticky
risk/non-waking behavior; **3 owned creations** cleaned. Final Platform typecheck,
architecture, docs and Biome checks passed. The fresh root gate above tested the
final product code; subsequent native-only proof additions passed their owning
lanes and fresh typecheck/static checks. No hosted/cloud rollout was performed.

State handoff to 415: `ProjectCoordinator.inspectSourceRecovery()` reads bounded
`source-recovery` metadata: exact recovery UUID, old token/epoch and trusted
native participation, IDE source generation, pending/blocked/preserved/cold
classification, fixed reason, optional physical generation and sticky
`continuityRisk`. No record/legacy owner/classification is **unknown**, not clean.
`ProjectSandbox.inspectDestruction()` reads bounded `last-destruction` intent:
exact purpose/correlation, request time, verified-retirement/potentially-lost
classification and sticky risk; omitted legacy risk is unknown. These methods
never hydrate/wake or expose source bytes. One latest receipt replaces older
classification only on later exact recovery/destruction; risk is not TTL-pruned
and a subsequent cold/retirement record cannot erase it. 415 must associate any
coverage/clearance with exact verified ready checkpoint and runtime/source
identity under the existing Project lease; there is deliberately no generic
reset/clear-fence or risk-acceptance API here.

Old transition: expired unreleased ownership → empty effects → physical destroy
→ replacement/cold restore. New transition: freeze old ownership → retained
settlement evidence → exact non-destructive bookkeeping barrier when no native
receiver was admitted; otherwise typed blocked inspection with extant files left
untouched. Durable effects never settle from expiry, reset or an empty runtime.
Older destructive admission/completion methods always refuse, and old epoch,
heartbeat, receiver, recovery and cleanup continuations cannot change a successor.
Normal verified idle retirement and explicit exact-owned destruction remain
separate; explicit destruction records possible continuity loss and does not
clear unresolved effects. Native execution (even returned completed) remains
conservatively blocked after ambiguous lease completion because arbitrary
unobserved/detached work cannot be proven stopped by current supported controls.
Provider/native inactivity or external hardware loss can still discard ephemeral
bytes: this task prevents application-level lease recovery from doing so, and
does not turn working edits into durable saves or close the parent beta blocker.

Docs impact: updated AGENTS.md and architecture/agent-interface/code-architecture/
configuration/testing/debugging docs for the non-destructive barrier, safe blocked
fallback, private bounded continuity evidence, canonical retry error and actual
proof/inspection limits. No new tool, backup service, infrastructure, config knob,
automatic checkpoint, deployment change or incident root-cause attribution.

Debug residues: removed — synthetic source/Git/D1 dump, temporary monitor/work-hold
strategies and private temporary test/gate logs removed after bounded evidence
was preserved here. Existing fixed nativePhase fixture attribution is retained
as normal test infrastructure and contains no source/provider data. No probes,
bypasses, scratch files, debug flags or owned provider resources remain. Native
observers verified exact teardown; Docker/worktree audit follows below. Normal
ignored tool-generated caches remain tooling-owned. Next executable: 415; 416
retains all integrated native/cloud source-to-release and historical RCA limits.

Final cleanup audit: all four exact task-owned temporary log files were deleted
after the bounded evidence above was preserved. Read-only Docker/process audit
found no live task-owned test container, Vitest or workerd process. The existing
`vibeeasy-postgres` developer database and older stopped containers (five/eleven
days old) are unrelated and were retained untouched. No blanket prune/reset.
Tracked/untracked audit contains only intended implementation, durable regression
coverage, active docs and 412/414/queue status updates. Final docs and diff checks
passed after completion/next-task updates; post-cleanup focused regression follows.

Post-cleanup focused imported regression passed **99/99**. Its exact temporary
summary log was then removed. Final running-container audit shows only the
pre-existing developer PostgreSQL container; no task-owned runtime/resource is
left. All requested local implementation/acceptance and cleanup are complete;
parent 412 remains open, with 415 next and hosted/integrated 416 unrun.
