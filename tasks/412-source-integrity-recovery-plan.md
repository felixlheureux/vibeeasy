# Task 412 — Stop Silent Source Regression During Recovery — Parent Plan

**Status:** Complete — 2026-10-12. Tasks 413–415 implemented; 416 accepted matching development rollout and integrated native/cloud proof. **Priority:** P0 / beta blocker. **Parent plan, not executable.**
**Execute immediately:** [413 completion](413-project-lease-completion-reconciliation.md) → [414 source-preserving recovery](414-source-preserving-lease-recovery.md) → [415 checkpoint continuity](415-checkpoint-source-continuity.md) → [416 integrated acceptance](416-source-integrity-native-cloud-acceptance.md). These precede independent test-performance Tasks 324/339. Do not interrupt an already-admitted operation or another agent's cleanup.
**Planning baseline:** `main` at `b8008b18d3d8bcab96a12afcf6713673337cb202`. Task 411's build-diagnostic changes have landed; they do not change coordinator/checkpoint recovery. Preserve its completion evidence and all other completed tasks.

## Goal and urgency

A failed lease-completion handshake must not quietly discard newer working source and allow an older recovered tree to be presented as a successful save of that work. Preserve existing exclusion of overlapping writers, exact checkpoint provenance and separate Live deployment. Source-integrity acceptance, not merely a successful build, closes this blocker.

## Evidence and limits — do not convert a hypothesis into incident attribution

The user's Sonic Feet Maker report concerns `prj_01m4rncphhfddvp7hxrhb2sgnt`, October 12, 2026, approximately **18:18–18:27 UTC**. The intended SVG feet customizer was reportedly absent from `src/client/App.tsx`, which contained a soundboard. Releases reportedly succeeded at 18:21:29 and 18:23:12 UTC, with a recovery release around 18:27:24. These are **user-reported observations**, not a verified checkpoint-to-artifact history.

Review of `94e8fce1578e03e0d888004d43fda5dbb2137436` found:
- `withProjectLease()` returns an action result, stops heartbeat in `finally`, ignores `release(false)` and swallows release exceptions.
- `acquireLease()` marks an expired unreleased lease `needsRecycle`; `ProjectCoordinator` calls `ProjectSandbox.recycleCompute()`, which destroys compute without the ordinary idle checkpoint path.
- `prepareLocalCheckpoint()` may recover the last finalized checkpoint when local preparation/source is absent, then capture it normally. That establishes consistency of the recovered tree, not continuity with earlier acknowledged edits.
- The deployment builder selects its recorded `sourceCheckpointId` and exact backup/SHA. Successful publication alone cannot establish that this checkpoint contained the user's requested feature.

The supplied `lease-loss-repro.mts` / `repro-results.json` recorded **12 assertions across four cases using copied function bodies and deterministic RPC/clock doubles**, not repository-import tests, native compute, PostgreSQL or Cloudflare. Cases: clean release; release request fails before commit; release commits but reply is lost; release refused at expiry. The latter two failure timings must not be conflated. Port the useful assertions into real repository-owned tests in 413; the scratch script is evidence context, not production code or acceptance.

**Conditional mechanism:** saved A → acknowledged working edit B → uncertain lease completion → destructive recovery → cold restore A → new checkpoint/release of A. This explains a possible class of regression, **not yet the historical Sonic Feet Maker cause**. If B was already durably checkpointed, this mechanism alone does not explain restoring A; inspect checkpoint selection, capture fidelity, later writes and activation provenance independently. Do not blame the agent, Cloudflare or a cache without evidence.

## Locked product and safety boundaries

1. A successful workspace write is not a durable checkpoint, but VibeEasy must not silently destroy its acknowledged result merely to repair ambiguous lease bookkeeping. Neither a generic warning nor longer lease alone is an adequate fix.
2. **Never remove fencing to preserve files.** Revoked owners cannot admit further effects; pending native/durable effects must settle before replacement. Empty effect maps, expired clocks, a successful client result or a running Container alone are not proof all older continuations/writers are harmless.
3. Default recovery must preserve an extant checkout and local D1. If safety or source continuity cannot be proved, retain the fence and return an actionable inspection-required state rather than automatically destroying or restoring over it. An explicitly authorized operator reset remains distinct; never forge that authorization.
4. No automatic checkpoint as a reflex during unknown execution: an old writer may still be active, and a manual checkpoint also queues a release. No new per-edit backup service, GitHub source remote, whole-disk snapshot architecture, write-ahead source journal or permanent transcript store.
5. A verified durable checkpoint remains saved if resuming compute or releasing coordination fails. Report that known durable outcome separately from working-runtime uncertainty; do not falsely say the save rolled back or retry it blindly.
6. Clean cold recovery from a proven latest saved state and initial starter bootstrap must continue working. Suspected loss of newer state must not silently promote an older snapshot as current work. Do not infer loss merely from Git SHA inequality or treat hashes as ordered versions.
7. Keep PostgreSQL current-checkpoint sequence and desired/active release fences, immutable R2 source identity, source-only versus DB-backed pairing and exact build provenance. Live may correctly remain on the previous release after a failed candidate; that is not permission to roll Working backward.
8. Do not touch the incident Project: no wake/ensure/read that hydrates cold compute, edits, checkpoint, release, reset, recovery overwrite or deletion. Read-only operator metadata/archive inspection must not mutate the running Project. Any actual restoration needs a separately authorized selected revision; inspect/export into an isolated location first.

## Authoritative owners and scope separation

- **413:** `apps/platform/src/ide/coordinator-client.ts`, `sandbox/coordinator.ts`, `sandbox/coordinator-lease.ts`: reconcile the exact lease's completion result without replaying the action or acting on a newer owner.
- **414:** existing coordinator recovery/admission and `sandbox/project-sandbox.ts` native receiver: stop automatic destructive recovery when source is not safely preserved, while retaining execution fencing. Resolve provably settled bookkeeping-only cases without destroying compute; unknown cases remain explicit and non-destructive.
- **415:** `ide/development-checkpoint-service.ts`, `ide/development-checkpoints.ts`, `ide/workspace-source.ts`, `sandbox/workspace.ts`: associate recovery/continuity evidence with the exact save; block misleading checkpoint promotion after unverified loss. Reuse the coordinator/recovery state from 414, not a second recovery service.
- **416:** evidence audit and actual imported/native/PostgreSQL/development-cloud A/B/C regression, including immutable release artifact content. No broad implementation within the acceptance task.

Each implementing child has its own narrow outcome and maximum two milestones. If new independent work is necessary, split before coding and keep this blocker open. Do not expand completed Tasks 243/383–386/400/411 or treat older waived tests as fresh passes.

## Current external research — revalidate against pinned APIs

At planning, `apps/platform/package.json` pins `@cloudflare/sandbox` **1.0.0**, Wrangler **4.147.0** and Miniflare **5.20261001.0-alpha**; actual workerd/lockfile/config must be checked before coding. Use **1.0 DirectoryBackup**, not older SquashFS-overlay 0.x documentation.

- https://developers.cloudflare.com/durable-objects/best-practices/error-handling/ — retries depend on idempotency; RPC failure is not proof a mutation did not commit.
- https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/ — asynchronous external operations can interleave; use owner-side storage transactions/gates for admission, not a client check-then-act.
- https://developers.cloudflare.com/sandbox/files/ — instance filesystem is not durable through instance loss; DO storage and directory backups have different lifetimes.
- https://developers.cloudflare.com/sandbox/sdk/migrate/backups/ — 1.0 restores ordinary files from R2 and can replace a directory; stop writers and preserve the repository's absent-target guard.

Cloudflare does not require VibeEasy to delete Project source after a failed application-level lease release. Any proposed safe non-destructive path must nevertheless be proved against native execution, not inferred from docs or single-threaded JavaScript.

## Required context and configuration policy

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/architecture.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md` and `docs/task-authoring.md`; children narrow this to their owners. The current contract says uncheckpointed state is ephemeral and cold recovery is transparent: reconcile those active docs **with implementation**, explicitly documenting the new no-silent-destructive-recovery boundary without promising universal durable writes.

No timeout/heartbeat increase is presumed. The incident's expired clock/elapsed time is unknown; deterministic failure timing is a test condition, not latency evidence. New internal completion/continuity records must be bounded, token/epoch-specific, survive required restarts and have an explicit safe retention rule; no TTL that makes missing evidence mean success. No new billing/production infrastructure or test framework.

## Evidence, release gate and completion

Each child: smallest failing regression first, retain related negative/race assertions, then affected checks and a fresh `corepack pnpm check` on the cleaned candidate. Actual imported code, real DO/native filesystem, PostgreSQL/R2 identity and deployed development behavior are different proof tiers. 416 owns their integrated final proof and matching rollout; local success alone does not close the beta source-integrity blocker.

Historical reconstruction can proceed read-only in parallel where authorized records exist, but missing incident access must not prevent reproducing/fixing the generic risk. Keep historical RCA explicitly unresolved if evidence cannot link the report to the mechanism. Report whether candidate B exists in a retained checkpoint/Git object/archive, without claiming destroyed never-backed-up bytes can be recovered.

**Order:** 413 → 414 → 415 → 416. Parent 412 closes only on documented source-preservation/fencing/continuity proof and exact owned cleanup. Deployment of only 413 is partial containment, not the completed data-loss fix. Preserve existing in-flight operations and completed Task411. Do not begin another unobserved customer release merely to see whether the problem repeats.


## Accepted integrated verdict — 2026-10-12

[Task416](416-source-integrity-native-cloud-acceptance.md) completed actual imported,
DO, native filesystem/Git/D1, PostgreSQL/R2 and matching development-cloud proof.
One dropped committed completion reply preserves/recovers exact B; a dropped native
completion request preserves B source/D1 while blocking unsafe save/release.
Later saved C and its failed release leave Working/current/desired C and Live B
intact; old completion, native mutation and intent replay do not rewind successors.
Final hosted2/2 and fresh repository32/32 (zero cache), plus actual native pending/
stale and retirement/fallback negatives passed with exact owned cleanup. Clocks,
coverage and fencing remain intact; no product/customer reset or production
infrastructure was introduced. Task416 records all failed experiments and tier
limits rather than converting them to passes.

Historical inspection proves the two early Sonic Feet Maker releases selected
identical soundboard source/compiled payloads; a later retained revision contains
SVG source. It does not establish when unsaved B existed or why early saves chose A.
No incident runtime/source/pointer was changed. Historical RCA stays unresolved;
independent generic protection and acceptance are complete. Development release
9e1fe1f0 includes the protective changes and verified pinned images. Continue with
422 under the current human queue order; browser/guidance work was not included.
