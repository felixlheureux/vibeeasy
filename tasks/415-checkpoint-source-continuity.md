# Task 415 — Prevent Checkpoint Promotion After Unverified Source Loss

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [412](412-source-integrity-recovery-plan.md). **After:** [414](414-source-preserving-lease-recovery.md). **Next:** [416](416-source-integrity-native-cloud-acceptance.md).

## Task-size gate

One outcome: a checkpoint cannot silently certify an older recovered tree as the user's latest work when newer source continuity is unverified. Existing checkpoint service/ledger and workspace preparation are the coupled owners, with Task414's existing recovery evidence; two milestones. No generic backup service, checkpoint management UI, deployment redesign or per-edit durability journal. Re-run the size gate before any change beyond these owners.

## Engineering-quality gate

**A — authoritative path.** `DevelopmentCheckpointService.checkpoint` holds the Project lease, prepares/quiesces source, captures/verifies R2, pairs D1, stages and finalizes through `DevelopmentCheckpointLedger`, then returns source SHA and manual release intent. `WorkspaceManager.prepareLocalCheckpoint` currently calls `recoverSource()` if preparation and Project directory are absent. `WorkspaceSourceService.currentCheckpoint` selects the latest finalized pair. A new capture can therefore consistently save restored A even if B was lost before this call. The finalization sequence guard prevents an old checkpoint pointer replay, but it does not prove continuity with previously acknowledged working bytes.

**B — reuse.** Reuse Task414 exact recovery/continuity record, existing runtime generation/source generation, checkpoint ID/sequence/backup SHA, current immutable R2 verification, `inspectIntent`, `inspectFinalized`, and canonical `WorkspaceCheckpointResult`/error mapping. Do not duplicate source selection or use mutable Workspace source in the deployment builder. Normal warm preparation must remain non-restoring; existing absent-target and corrupt-marker rejection are retained.

**C — atomicity, recovery and known durability.** Evaluate continuity under the same Project lease **before capture/stage/finalization can promote a recovered baseline or declare a manual release**. Preserve immutable source+D1 pairing and PostgreSQL compare/sequence locks. Record any minimal coverage acknowledgement only for the exact verified ready checkpoint and runtime/source generation; reconcile lost responses by exact record, never mark coverage on a failed stage. Generation counters can advance for conservative/non-byte-changing activity: they are not by themselves proof data was lost or restored. Account for updates between capture, finalization and deferred cleanup. Existing ready-intent replay must not move current/desired pointers backward.

**D — transparent versus hazardous recovery.** Clean cold resume from a proven current saved pair remains supported. If the runtime vanished with newer acknowledged or potentially unsettled work not covered by that pair, preserve/report the discontinuity and stop a normal checkpoint/release promotion pending inspection. A missing legacy marker is uncertainty, not automatic bootstrap or proof of loss. Do not restore over extant source, silently accept recovered A, or mint a newer checkpoint ID to hide older content. Conversely, if B genuinely finalized durably, later runtime cleanup failure must not be described as failed/undone save; its exact persisted identity remains recoverable. A failed candidate still leaves prior Live serving without rolling Working back.

**E — external constraints.** Verify parent412 Cloudflare Sandbox **1.0** docs/source and current PostgreSQL/Drizzle transaction usage. Immutable backup integrity establishes what was captured, not whether missing earlier edits existed. DO and PostgreSQL do not share one transaction: any coverage handshake must be idempotent/inspectable and a lost response must fail closed, not grant source continuity. No new distributed commit framework. Hosted behavior remains separate proof in 416.

**F — metadata/config.** Prefer existing coordinator recovery receipt plus exact checkpoint association; add only minimal trusted continuity/coverage metadata to the current owner if genuinely necessary, with an additive migration only when required. No new table/service of customer source versions. State lifetime/pruning cannot cause unknown to mean safe. Preserve all checkpoint/admission/heartbeat deadlines and quotas. Public error/result changes, if needed, have one canonical `@vibeeasy/contracts` owner and actual REST/MCP consumers; no provider/generation internals leaked into normal user DTOs.

**G — rules → owners → proof.** `WorkspaceManager` preparation → warm B is kept, clean cold B restored, dirty/unknown cold recovery explicitly distinguished. Checkpoint service+ledger → no stale A promotion or new release intent on blocked continuity; already-ready B remains saved. Source backup service → exact archive/file bytes and Git identity, not stubbed SHA strings. Shared error mapping → nontechnical, inspect-first message accurately distinguishing recovered older source, uncertain working state and known saved checkpoint; no claim of rolled-back writes or automatic retry. Existing process/source and public contract tests cover these states. No form/new UI/provider purchase work.

## Goal / why now

After an incident like saved soundboard A and newer customizer B, a successful new checkpoint must either contain the verified intended B bytes or explicitly report that source continuity is not established. A success label for a newly captured A is not sufficient evidence of preserving B.

## Required context / starting map

Read parent412, 413–414 completed evidence, `AGENTS.md`, `docs/README.md`, `docs/architecture.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md` and template. Inspect:
- `ide/development-checkpoint-service.ts`, `development-checkpoints.ts`, `workspace-source.ts`, `admitted-operations.ts`, `runtime.ts`.
- `sandbox/workspace.ts`, `ide-runtime.ts`, `git.ts`, `local-git.ts`, `project-sandbox.ts` source capture/restore, and Task414 receipt.
- `development-source-backups/service.ts`, current `packages/db` checkpoint/source schemas, and `deployments/intent.ts` for preserved manual release transaction.
- Existing `sandbox/workspace.test.ts`, source hydration/native capture tests and real PostgreSQL checkpoint/release-intent integration. Verify exact test paths from the current tree before editing.

## Locked scope / implementation choices

Use the existing manual/automatic checkpoint flow; no always-on autosave or new caller flags that assert an old snapshot is current. Keep bootstrap permitted only for a truly new Project with no checkpoint history. The continuity decision must not rely only on timestamps, lexicographic hashes, matching `.git/HEAD`, absence of an effects row or an agent saying 'saved'. If explicit acceptance of an older baseline is needed for operator recovery, it must be separately authorized and identify that chosen baseline; don't infer it from an ordinary later checkpoint request or ship a new restore UI here.

Expected changes: narrow internal preparation/continuity projection, checkpoint admission and shared truthful error/result only where required. Minimal existing state/schema extension may change if essential; document restart/rolling-deploy behavior. Do not change publication, dispatch KV, install policy, output quotas, or Task411 diagnostics. Service tests must assert source content, not only call order or new checkpoint IDs.

## Implementation playbook

### Milestone 1 — exact continuity decision before save promotion

Define the smallest internal result distinguishing warm current source, verified clean recovery and unverified/potentially lost newer work, reusing Task414 evidence. Thread it through existing preparation and checkpoint service. A blocked save must not update `currentDevelopmentCheckpointId`, stage a misleading replacement as current, declare a new desired release, or reset source/D1. Associate a cleared risk/coverage state only with exact successful verified finalization and preserve monotonic current/desired pointers. No global timestamp heuristic.

### Milestone 2 — real source/pair and public-truth regressions

Fixture: commit/save A, make visibly different B (tracked edit + new file + deletion; DB-backed variant includes sentinel), inject discontinuity, attempt next checkpoint. Verify safe preserved B or canonical blocked outcome with unchanged A pointer and no new release. Add clean cold B after a successful B checkpoint; lost finalization reply; successful B followed by resume/release failure; replay of old intent after newer C; unknown/corrupt legacy marker. Verify archive file bytes and paired D1 against metadata in real native/PostgreSQL tiers. Public REST/MCP outputs must distinguish saved versus uncertain working state without source/token leaks.

## Verification ladder / failure cases

Start with the selected workspace/checkpoint service regression and actual schema/error tests; then existing PostgreSQL integration plus native source/R2/D1 lane (inspect scripts and nonempty file selectors). Run affected Platform/contracts typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh `corepack pnpm check` on the cleaned candidate. Keep old warm/no-restore, corrupt-marker, absent-checkpoint and no-provider-on-denial tests; explicitly migrate only cold-success assertions that assumed continuity without evidence. Task416 owns final deployed A/B/C chain. A successful build alone is never the acceptance oracle.

## Documentation impact

Reconcile `docs/architecture.md` and `docs/agent-interface.md`, plus the narrow root `AGENTS.md` cold-recovery wording if needed: recovery is transparent when safe, not silent after known/possible loss. Checkpoint durability remains the explicit source boundary. Add concise inspection guidance to the existing debugging owner; no new runbook framework or required local CLI for ordinary end users.

## Acceptance criteria

- [ ] Warm newer files, additions/deletions and applicable D1 survive a subsequent save with matching actual backup bytes.
- [ ] Unverified newer-state loss cannot silently promote recovered A or queue a new manual release; truthful inspection-required result and previous durable state preserved.
- [ ] Clean initial bootstrap and clean cold recovery of the latest verified checkpoint still work without blanket false-positive blocking.
- [ ] Ready-save replay, finalized B with failed cleanup, concurrent coverage changes and old-intent replay preserve truthful durable success and monotonic pointer selection.
- [ ] Internal continuity state is bounded/restart-safe; shared error/result consumers agree without provider/source leakage or new backup/billing infrastructure.
- [ ] Focused real native/PostgreSQL/public-contract checks and fresh full gate pass; exact cleanup and remaining 416 cloud evidence recorded.

## Stop condition / completion report

Stop at truthful, source-consistent checkpoint promotion. Do not expand into complete source-history UI or claim destroyed unbacked bytes recoverable. Report state association/atomicity, current-versus-recovered file and archive hashes, D1 pairing, blocked no-effects and known-save cases, actual tested boundaries, research, docs and debug residues. Hand off immutable identities and remaining causal questions to 416.
