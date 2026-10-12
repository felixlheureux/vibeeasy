# Task 413 — Reconcile Project Lease Completion Before Reporting Success

**Status:** Queued — 2026-10-12. **Priority:** P0, first executable now. **Parent:** [412](412-source-integrity-recovery-plan.md). **Next:** [414](414-source-preserving-lease-recovery.md).

## Task-size gate

One outcome: the exact admitted operation cannot return an ordinary successful completion while its lease cleanup is unconfirmed. Two tightly coupled boundaries (client completion and coordinator-owned evidence), at most two milestones, one lost-release-response failure model. No source backup, compute-recovery policy or deployment implementation here. If the diff becomes a new coordination framework, split it before coding.

## Engineering-quality gate

**A — authoritative path.** REST/MCP → `HeadlessIdeService.admitted` → `withProjectLease` (`apps/platform/src/ide/coordinator-client.ts`) → `ProjectCoordinator.release` and `coordinator-lease.ts`. Today `finally` stops the heartbeat, ignores `release(false)` and swallows exceptions even after a successful action. The last source-generation check precedes this handshake and cannot prove it succeeded.

**B — reuse.** Existing token/epoch ownership, admitted-effect ledger, fresh-stub pattern, `ProjectOperation`, `VibeEasyError` and canonical `workspace.outcome_unknown` / `inspect_first`. Reuse `coordinator-client.test.ts`, `coordinator-lease.test.ts` and actual DO tests. Do not copy the review harness's implementation into tests; import repository functions and exercise the real coordinator at the appropriate tier.

**C — race/retry model.** Distinguish release committed; release committed but reply lost; release never reached/committed; owner expired/refused; another owner acquired; unresolved effects; observation unavailable. Reconciliation is exact-token/epoch and read-only with respect to the application action. It must not rerun writes, reacquire on behalf of an old token, revoke/release a replacement, or turn an empty/absent record into completion proof. A late heartbeat or release reply after completion cannot damage a successor. Do not prolong operation deadlines to hide ambiguity.

**D — trust and result truth.** Only coordinator-owned durable state proves completion. Caller result, fake approval flags and public error text are not settlement evidence. Preserve the primary application error and existing unknown command result; attach/report cleanup uncertainty through current safe error semantics without leaking token/DO/provider IDs. If a checkpoint already finalized, its durable save/release intent must not be reported as rolled back; use exact committed evidence and the existing saved-but-runtime-unavailable distinction when applicable. This task concerns safe completion, not a promise every successful write is a durable save.

**E — external guarantees.** Read official Cloudflare DO error handling and input/output-gate rules linked in parent412, plus pinned runtime/source. A rejected RPC can follow a committed state change. A fresh stub is not a new lease. DO storage transactions own the decision; no network call inside them. The copied-function review establishes a failing client transition only, not a hosted provider history.

**F — constants/state.** Keep `RuntimeConfig.coordinator` clocks and all product quotas unchanged. If current state cannot establish exact terminal outcome, add only the smallest internal bounded completion receipt/state under the existing coordinator; specify token/epoch, stale-reader behavior and safe pruning. Do not create an unbounded per-request history or use a TTL whose expiry proves success. Older durable state without new evidence remains explicitly uncertain.

**G — rules → owners → proof.** Coordinator transaction/receipt → exact same-owner reconciliation and replacement-owner negative test. Client adapter → successful result delayed until release result/evidence is known, no replay. `packages/contracts` error catalog/REST/MCP mappers → same semantic outcome across transports, no custom DTO. Native receiver effects remain authoritative; no UI/Form/Query, OAuth, public tool or provider storage change.

## Goal / why now

A completed source edit followed by a lost or refused release handshake must not be presented as entirely settled when the next request may enter destructive recovery. This is the first containment step; Task414 fixes that recovery hazard, so 413 alone is not final source-safety acceptance.

## Required context / starting map

Read parent412, root `AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md` and the task template. Inspect `ide/coordinator-client.ts`, `ide/project-operation.ts`, `ide/lease-admission.ts`, `sandbox/coordinator.ts`, `sandbox/coordinator-lease.ts`, `sandbox/native-admission.ts` and their tests. Verify the actual complete caller/receiver path; if newer code already fixes a branch, keep it and narrow the task.

## Locked scope and implementation choices

Expected changes: exact completion decision in `coordinator-client.ts`, small owner-side read/receipt support in `coordinator.ts`/pure lease state only if required, and focused tests. Prefer existing state before adding fields. A canonical error extension is allowed only if current errors cannot communicate known-save versus cleanup uncertainty; document the shared schema and consumers in the same change. No new public lease API or caller idempotency ceremony.

Do not change `recycleCompute`, Container lifetime, checkpoint capture/finalization, source restore or release activation in this task. Preserve effect-ledger exclusion, expected application errors and native cleanup. Do not merely replace every result with a generic error: committed cleanup must reconcile correctly and the normal successful path should stay cheap.

## Implementation playbook

### Milestone 1 — failing repository-owned completion matrix

Port the four extracted-harness cases into imported code tests, using controlled clocks and failures at the narrow RPC boundary: normal release; request failure before coordinator commit; response loss after commit; expiry/refusal before release. Add successor-owner and unresolved-effect assertions. Prove the current success-under-unconfirmed-release behavior first. Do not mock `withProjectLease` or the transition under test. Record which cases remain simulations versus actual DO execution.

### Milestone 2 — exact completion reconciliation

Implement a bounded completion decision and owner-side evidence as needed, without rerunning the action. Only verified same-lease completion can preserve the ordinary success. Unavailable/ambiguous/refused completion produces appropriate inspect-first outcome, not false rollback or a fresh write. Cover late heartbeat/release, DO recreation, repeated completion reads, existing action failure and already-finalized checkpoint truth. Keep original deadlines and require no work to survive outside the owning lifetime merely to log success.

**Gate:** all matrix cases pass; former owner cannot affect successor and committed lost-reply cleanup does not manufacture a recycle or duplicate action.

## Tests and verification ladder

Start with `corepack pnpm --filter @vibeeasy/platform test:unit src/ide/coordinator-client.test.ts` and the actual existing lease test selector (verify discovered paths/config). Extend the current `test:worker` lane for real coordinator persistence/DO restart as required; zero selected tests are not a pass. Then affected Platform typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, and fresh `corepack pnpm check`. Task416 owns actual native source/checkpoint/cloud chain. Preserve useful negative tests rather than deleting old assertions because behavior changed; identify intentional success-semantics replacements.

## Documentation impact

Reconcile completion/inspect-first semantics in `docs/architecture.md` and `docs/agent-interface.md` where actually changed. Keep the explanation that known durable checkpoint success and uncertain runtime cleanup are different. Do not edit completed task evidence or claim hosted rollout from local tests.

## Acceptance criteria

- [ ] Normal completion and committed-but-lost release acknowledgement return the correct known result through authoritative owner evidence.
- [ ] Failed/unconfirmed/refused cleanup cannot silently accompany ordinary success; no automatic replay of the application action.
- [ ] Exact token/epoch, outstanding effects, late callbacks and replacement owner are protected, including restart and stale/missing evidence.
- [ ] Primary application error and known finalized-save truth are preserved; safe shared REST/MCP outcomes contain no internal credentials/IDs.
- [ ] No deadline increase, new queue framework, destructive recovery change or unbounded completion record.
- [ ] Focused imported/DO tests, affected checks, fresh full gate and owned cleanup recorded; native/cloud obligations remain explicitly with 416.

## Stop condition / non-goals / completion report

Stop at verified completion-handshake semantics. Do not add backup-on-every-write, disable fencing or solve incident recovery here. Report implementation owners, before/after matrix, receipt/atomicity and pruning, exact research/pins, tests actually run, primary-versus-cleanup outcomes, docs, deviations, and `Debug residues: removed / intentionally retained / unresolved`. Handoff explicit internal evidence contract to 414.
