# Task 386 — Classify Unknown Checkpoint and Mixed Source Recovery

**Status:** Queued — 2026-10-11
**Priority:** P0 — investigate a possible source-coherence/durability defect before beta release.
**Independent of:** Browser Run Tasks 383–385; may be investigated separately once their owned cloud resources have settled.
**Predecessors:** completed Tasks 252 and 312; retain Task 114 source integrity rules.

## Task-size gate — before implementation

[x] One evidence/audit outcome: determine whether the reported mixed source after `workspace.outcome_unknown` is expected loss of uncheckpointed changes or a breach of finalized checkpoint coherence.
[x] Focused read-only correlation plus one narrow recovery fault-injection proof, not general persistence redesign.
[x] Maximum three audit milestones; any proven product repair becomes a *new* narrow executable task under `tasks/TEMPLATE.md`.

Do not treat this as authorization to modify a human Project or deploy a speculative recovery fix.

## Engineering-quality gate

**A/B — authoritative state.**
PostgreSQL current ready development checkpoint + Project source-backup metadata + exact optional D1 snapshot is the durable pair. Immutable DirectoryBackup/R2 archive and verified Git SHA supply source identity. Project Sandbox filesystem, Vite compilation, `workspace.status` and process logs are transient/observational. Reuse `DevelopmentCheckpointService`, `DevelopmentCheckpointLedger`, `WorkspaceSourceService`, `WorkspaceManager`, `ProjectCoordinator` and existing native source-recovery tests. Historical Task 312 owns cold checkpoint recovery and must not be reopened.

**C — races, unknown outcome, durability.**
- Physical compute is disposable; **uncheckpointed edits may be lost** on legitimate retirement/recreation. Passing `pnpm check` does not make source durable.
- A reported `workspace.outcome_unknown` is **not** proof checkpoint committed or source was lost. Inspect same operation intent, finalized PostgreSQL current pointer, exact archive/checksum/Git SHA, and observed recovery before retry.
- After a **confirmed ready checkpoint**, every restored file must correspond to one exact source archive/commit (paired with matching D1 snapshot if applicable). No mixture of unrelated captured generations and no silent template fallback after checkpoint history.
- Concurrent edit/ensure/idle-retirement/checkpoint must respect the Project lease/generation fences. Unknown provider capture/restore response never licenses a second blind capture, forced overwrite or physical destruction.
- Separate response-lost-at-ack from source-capture partial, rehydrate/reset and intentionally unsaved changes.

**D — trust.**
User Project `prj_01m4k9d1phf02vft2xkwad6hjz` is **evidence only**: read metadata/logs within authorized existing diagnostics; do not write/read arbitrary customer source into reports, delete/reset it, alter its checkpoint or expose its preview tokens. Any destructive physical replacement uses only a verified owned disposable test Project. SQL/provider object IDs and source bytes stay private; report bounded hashes/states/timestamps only.

**E — Cloudflare 1.0 facts.**
- Cloudflare Sandbox 1.0 instances are ephemeral: files and running processes end with the physical instance unless explicitly restored from snapshot/backup. An app port being ready is not persistence evidence.
- Cloudflare 1.0 `DirectoryBackup` uses R2 archive and integrity verification; restoring replaces the target directory with ordinary files. A process whose CWD was in the removed directory can retain a stale deleted working directory until restarted. Verify exact pinned 1.0.0 source/runtime and existing `WorkspaceManager` quiescence before treating this as a possible cause; it is **not** yet evidenced in Pew Pew.
- Provider snapshot behavior is distinct from VibeEasy's committed PostgreSQL checkpoint and optional development D1 pair.

Official:
https://developers.cloudflare.com/sandbox/concepts/lifetime/
https://developers.cloudflare.com/sandbox/sdk/migrate/backups/
https://developers.cloudflare.com/sandbox/files/
https://developers.cloudflare.com/sandbox/previews/

**F — constants/timeout.**
Existing `RuntimeConfig` checkpoint/maintenance clocks and `EnvironmentConfig` provider coordinates are canonical. Historical call was `workspace.outcome_unknown` with no known elapsed clock; no change to checkpoint, idle-retirement, Sandbox/container or operation timeout without `docs/testing.md` classification.

**G — rule → owner → proof.**
- Durable authority → `DevelopmentCheckpointLedger`/`WorkspaceSourceService` → one finalized current checkpoint/hash/pair, no template fallback.
- Coordination/unknown outcomes → `ProjectCoordinator`/`DevelopmentCheckpointService` → one staged intent and inspect-first reconciliation.
- Native backup → `@cloudflare/sandbox@1.0.0` adapter + R2 integrity → exact restored Git tree versus committed hash after physical loss.
- Tests → `docs/testing.md` real PostgreSQL + native physical recovery, followed by scoped cloud evidence if provider-only mechanism suspected.
- No UI/forms, new public DTO, release workflow, deployment/candidate or production data change.

## Goal

Produce a falsifiable, evidence-backed classification of the Pew Pew mixed-source observation and preserve or add the smallest exact-pair recovery regression if the classification exposes an uncovered correctness invariant.

## Why now / preserved dogfood evidence

October 10–11 project `prj_01m4k9d1phf02vft2xkwad6hjz` reported checkpoint error `0a869c08-a948-4150-8bf1-595488c20c41` (`workspace.outcome_unknown`), then `workspace.status: cold`. On reinspection it reported newer `config.ts` and `level-layout.ts` but older `GameScene.ts` and `README.md`, plus missing campaign test. The agent later rebuilt and checkpointed successfully. These are **agent observations**, with no recorded before/after source hashes, ready checkpoint pointer or proof those edits were durable. Do not call this a confirmed corruption/persistence failure.

Task 312 fixed a different physical-retirement checkpoint preparation blocker. Task 252 intentionally disabled periodic checkpointing during active development while retaining checkpoint-before-idle-retirement. A cold workspace is not itself a defect.

## Required context / current starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/architecture.md`, `docs/debugging.md`, `docs/testing.md`, `docs/external-dependency-research.md`, Tasks 252/312 and Task 114's current conclusions.
Inspect:
- `apps/platform/src/ide/development-checkpoint-service.ts` and `development-checkpoints.ts` — staged/ready intent and current pointer.
- `apps/platform/src/ide/workspace-source.ts` and `development-source-backups/service.ts` — exact current archive and SHA.
- `apps/platform/src/sandbox/workspace.ts`, `ide-runtime.ts`, `source-backups.ts` / `source-hydration.test.ts` — cold preparation and restore ownership.
- `apps/platform/src/ide/idle-retirement.ts` and `apps/platform/src/sandbox/project-maintenance.ts` — retirement/checkpoint race fences.
- Existing PostgreSQL integration and real native physical-replacement tests; reuse rather than building another harness.

## Scope, non-goals and investigative sequence

### Milestone 1 — historical correlation without mutation

Inspect the private error/operation timeline within retention:
~~~bash
corepack pnpm diagnose 0a869c08-a948-4150-8bf1-595488c20c41 --env development --kind error_id --since 7d --json
~~~
Identify whether failure was in ensure, capture, finalization, retirement or restore; retrieve current ready checkpoint identity and archived source checksums via **read-only** authorized paths. Record known last-good SHA, affected edit timestamps, whether a checkpoint was acknowledged, and the first observed cold/preparation boundary. If logs missing, explicitly mark unproven. Do not request the user's code dump merely to speculate.

### Milestone 2 — separate hypotheses in a focused owned fixture

Use the existing native/real PostgreSQL failure-injection boundary to distinguish:
1. Unsaved edits + verified physical retirement → expected loss relative to last **ready** checkpoint; never claim they were saved.
2. Ready finalized backup + physical replacement → exact restored source tree/commit and optional D1 pair, no hybrid.
3. Capture/commit response loss or staged intent + recovery → inspect same operation first; no blind repeat/newer+older file mixing.
4. If warranted, restore with a live process CWD to check Cloudflare 1.0 replace-directory semantics; restart only via established controlled process manager.

Define expected outcome and falsifier before the selected run. Do not force a destructive cloud reset against the human Project. Native fake response loss cannot establish real R2 provider correctness by itself.

### Milestone 3 — classify and hand off

Report one of: expected uncheckpointed loss, verified durable checkpoint divergence, still unknown due to missing evidence, or another supported first failure. If a confirmed durability defect exists, author a small causal fix task after this audit with exact owner/proof; **do not implement it here**. If exact coherent restore already covered, record actual retained test and gap rather than adding redundant tests. Only run focused provider/cloud verification if the native boundary cannot answer the causal question, with disposable ownership and cleanup proof.

## Tests / verification

Selected real PostgreSQL checkpoint integration, selected native source-only and DB-paired recovery cases, and repository documentation/architecture checks. Use commands that actually select current test files; do not claim skipped provider tests passed.
~~~bash
corepack pnpm check:architecture
corepack pnpm docs:check
~~~
New permanent product-test code is allowed only if it directly closes a missing narrow recovery assertion; otherwise keep audit evidence inside this task. If code/tests change, complete with fresh `corepack pnpm check` and relevant true native/cloud proof. Preserve redacted failure evidence and cleanup exact owned resources.

## Acceptance / stop condition

- [ ] Historical first-error timeline and current authorized checkpoint/archive truth are recorded, with unavailable data explicitly labelled.
- [ ] Each observed missing/old/new file is classified against an acknowledged ready checkpoint or unsaved transient work, without inferring durability from compilation.
- [ ] The minimal real PostgreSQL/native recovery experiment distinguishes the competing explanations and verifies the committed exact source + optional D1 pair invariant.
- [ ] No real-user Project mutation, forced reset, speculative timeout/retry or hidden template fallback; cleanup and retained debug evidence verified.
- [ ] A confirmed product defect has a separate **bounded** correction task; a non-repro or expected-loss result is not mislabeled as a platform repair.

## Completion report

~~~text
Observed historical state / evidence gaps:
Cloudflare 1.0 source/runtime facts:
First failing boundary; confirmed/rejected/unknown hypotheses:
Ready checkpoint and exact source/SHA/DB-pair proof:
Focused tests / provider proof / cleanup:
Product defect task needed?:
Debug residues:
~~~
