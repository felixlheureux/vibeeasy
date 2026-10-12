# Task 414 — Preserve Working Source During Lease Recovery

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [412](412-source-integrity-recovery-plan.md). **After:** [413](413-project-lease-completion-reconciliation.md). **Next:** [415](415-checkpoint-source-continuity.md).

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

- [ ] Settled bookkeeping-only recovery preserves actual newer source/local D1 and rejects all former-owner effects.
- [ ] Unknown/unsettled execution cannot trigger automatic destructive recovery, restore-over-existing or overlapping replacement work.
- [ ] Exact generation/recovery identity survives retries and DO recreation; stale completion/reset cannot act on a successor.
- [ ] Existing explicit reset and clean idle retirement remain distinct and attributed; no unapproved customer reset/checkpoint/release.
- [ ] Durable continuity-risk evidence is available to 415; missing/legacy state never becomes invented proof of preservation.
- [ ] Imported state, real native/DB checks and fresh full gate pass, with actual scope, remaining provider evidence and exact cleanup recorded.

## Stop condition / completion report

Stop at safe source-preserving or explicitly blocked **lease recovery**. No broader filesystem persistence redesign. Report old/new state transitions, native fencing proof, exact B hashes and D1 result, blocked path/operator action, supported pinned APIs, test commands and results, doc changes and `Debug residues`. Hand off the continuity evidence contract to 415. A mere warning while automatic destruction remains is not completion.
