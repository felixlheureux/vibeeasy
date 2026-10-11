# Task 386 — Classify Unknown Checkpoint and Mixed Source Recovery

**Status:** Evidence audit complete — 2026-10-11; historical cause remains unknown, current R2 integrity and focused exact source/D1 recovery verified. Supplemental native receipt-test deadline failures are retained below, not waived or reported as passes.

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

- [x] Historical first-error timeline and current authorized checkpoint/archive truth are recorded, with unavailable data explicitly labelled.
- [x] Each observed missing/old/new file has an explicit unknown-durability classification because no contemporaneous hash/timestamp/acknowledgement exists; no durability is inferred from compilation.
- [x] The minimal real PostgreSQL/native recovery experiment distinguishes unsaved loss from exact-pair restoration and verifies the committed exact source + optional D1 pair invariant. It does not reconstruct the missing historical evidence.
- [x] No real-user Project mutation, forced reset, speculative timeout/retry or hidden template fallback; cleanup and retained debug evidence verified.
- [x] No confirmed product durability defect was found, so no speculative repair task is authored; this unknown historical outcome is not mislabeled as a platform repair.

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

## Audit execution record — 2026-10-11

Docs impact: task evidence and queue only unless a missing recovery assertion is found; no product behavior change authorized.

Expected / observed: cold recovery must select one ready PostgreSQL source + nullable D1 pair; the reported file mixture has no contemporaneous hashes or acknowledged checkpoint identity.
Authoritative path: DevelopmentCheckpointService → DevelopmentCheckpointLedger and DevelopmentSourceBackupService; WorkspaceSourceService selects current hydration source under the Project lease; WorkspaceManager/GitManager restore and verify it. Physical compute is disposable.
Hypothesis: reported newer/older files could already coexist in the last durable archive while later edits were transient. Falsifier: a file/hash in recovered source differs from the exact finalized archive after verified physical replacement.
Alternative: capture/finalization response loss leaves an inspectable intent, not permission for another capture or source/D1 generation mixing. Falsifier: replay recaptures or advances current truth to a mismatched pair.

Selected experiment: existing real PostgreSQL checkpoint tests for current pair, staged/ready response-loss reconciliation, revision mismatch and fail-closed history; native source-backup lost-response tests plus source-only and DB-backed physical recovery. A mock cannot prove PostgreSQL transactions or native archive extraction; existing tests already exercise the required invariant, so no duplicate harness is planned. Native tests use the existing local image and fixture-owned containers/R2 emulator objects, with exact teardown and zero-residue verification. No human Project write/reset or cloud deployment is planned. Broad unrelated production/browser journeys are omitted.

Initial diagnostic prerequisite: sandboxed Doppler cannot access the system keyring. Escalated canonical command reached a separate tooling failure: its Doppler re-exec omits `--import tsx`, so `scripts/diagnose/cli.js` cannot resolve. Retain that first failure; use explicit Doppler execution with the original TypeScript loader for the same read-only query, without changing diagnostic product/tooling code in this audit.

First focused results: 16 real PostgreSQL tests passed (51 intentionally unselected). Native receipt selection: interrupted multipart intent passed; completed capture and lost-restore cases failed at existing clocks (20s native backup verification and 30s outer restore fixture), not an observed divergent restored tree. All eight owned container creations were cleaned with zero residue. Evidence: `/private/tmp/vibeeasy-386-postgres.log`, `/private/tmp/vibeeasy-386-native-receipts.log`.
Next experiment: run unchanged lost-restore case alone after verified cleanup, with PostgreSQL work already settled, to distinguish scheduling contention from a reproducible failure at its existing deadline. No timeout/retry/product change. Then select existing source-only and non-authenticated D1 physical-recovery cases under their original 180s bound; these exercise the actual source/SQL pair rather than receipt clocks. Existing unique-image/owned-object cleanup remains mandatory.

Historical correlation: explicit Doppler/tsx diagnostic completed with `found: false` for the error ID over seven days. This is missing retained correlation, not proof of no failure. Read-only development PostgreSQL history contains eleven ready checkpoints, all source-only. Current sequence 11 finalized 2026-10-10T17:06:43.824Z; last manual sequence 10 finalized 17:04:49.141Z with the same Git SHA `65efa042170e8a65bffc15bfbc7d17a793f71dbc`. Current archive metadata: 181320 bytes, SHA-256 `7a270cf1cad65af04ef30614d832cd37b8135381b9824bd7810a252cf30d36a8`. No error/intent identity can yet be associated with these rows, and later ready history cannot prove an earlier acknowledgement.
Next read-only provider question: does the exact current Project-owned R2 object match that metadata? Retrieve only that object through pinned Wrangler 4.147.0 `r2 object get --remote --pipe`, bounded to 1MiB/60s in the private scratch harness; report only size/hash/equality, no source bytes/provider IDs. PostgreSQL selection is read-only and commits no mutation; no extraction, Sandbox wake or reset. Discard bytes after hashing and remove the owned scratch script. A metadata read alone cannot establish object integrity.

Provider result: exact current archive size and SHA-256 match PostgreSQL (`matches: true`); private redacted evidence `/private/tmp/vibeeasy-386-current-integrity.log`. Source contents were not extracted or reported.
No-progress reassessment: unchanged isolated lost-restore test also expires at its 30s outer clock; four owned creations cleaned, zero residue. Stop repeating that method after two attempts. It has not reached a proven divergent tree; do not increase any clocks or call a native timeout human-Project corruption. Proceed with the independently scoped existing physical pair test, which has its own unchanged 180s test/operation budget, and retain both receipt failures as unresolved acceptance evidence.

### Research and historical classification

Repository revision: `0cea12436a9e247a0e39c27eded3e90e272e3000`; initial tracked/untracked working tree was clean. No product/test/configuration code changed. Native image: `sha256:fa2270adce4216f21366a765906bca1e67e80bb028ea8f5b81a8039e091b6235`.

Research checked current official [lifetime](https://developers.cloudflare.com/sandbox/concepts/lifetime/), [files](https://developers.cloudflare.com/sandbox/files/), [backup migration](https://developers.cloudflare.com/sandbox/sdk/migrate/backups/) and [DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/) docs against installed `@cloudflare/sandbox@1.0.0` source/types. Pinned restore extracts beside the target and swaps only after verified download; connection loss can leave replacement outcome unknown. The documented deleted-process-CWD hazard is real at the raw SDK boundary, but this repository requires stopped managed roles and an absent target before restore; an existing target is verified, never overwritten. No historical evidence implicates that hazard here, so no separate live-CWD mutation experiment was warranted. Cloudflare snapshots are not VibeEasy checkpoint business truth.

| Reported observation | Evidence-backed classification |
| --- | --- |
| Newer `config.ts` | Unknown durability: no edit timestamp/hash or acknowledged checkpoint association preserved. |
| Newer `level-layout.ts` | Unknown durability for the same reason. |
| Older `GameScene.ts` | Unknown: cannot distinguish a file already present in the saved revision from loss of a later unsaved edit. |
| Older `README.md` | Unknown for the same reason. |
| Missing campaign test | Unknown: no proof that the test entered any ready checkpoint. |
| `workspace.outcome_unknown` then cold | Unknown first failing boundary; error lookup returned no retained correlation. Neither response nor cold status proves commit or corruption. |

Current archive integrity is verified; historical restored-file coherence is **still unknown due to missing evidence**, not confirmed corruption and not confirmed expected-loss diagnosis. No arbitrary human source was extracted, reported, edited or reset. Passing build/check would establish neither durability nor acknowledgement.

Additional focused proof: 51 hydration/workspace/quiescence unit tests passed; three PostgreSQL tests passed in the additional stage/finalize-response-loss/concurrency selection (64 unselected). Existing assertions cover exact current selection, no template fallback, changed-revision rejection, no DB downgrade, inspect-first receipt reconciliation and no pointer rewind. No new permanent test duplicates those invariants. Evidence: `/private/tmp/vibeeasy-386-hydration.log`, `/private/tmp/vibeeasy-386-postgres-loss.log`.

### Completion report

- **Observed historical state / evidence gaps:** eleven ready source-only checkpoints and exact current archive integrity verified. Missing retained error/intent correlation, edit timestamps and before/after file hashes prevent historical attribution. No current row proves the unknown request was acknowledged.
- **First failing boundary:** historical boundary unknown. Supplemental isolated native test observed successful SDK restore (118ms), settled injected acknowledgement loss and `recycle=false`, then its 30s outer fixture expired while `WorkspaceManager.prepare` reconciled/prepared the target. This is a reproducible test failure, not evidence of a mixed restored tree. Completed-capture receipt case separately hit a 20s native verification deadline. No timeout or retry was changed, and no third repeat was attempted.
- **Ready checkpoint / exact pair proof:** `development-db.runtime.test.ts`, selected `manual checkpoint recovers exact saved source and optional D1 after physical retirement.*App=false`: **2 passed, 3 unselected**, 225.27s aggregate. Both preserved captured Git SHA and saved source after physical destruction; later source edits disappeared. DB-backed case restored the saved row and excluded the later row. Source-only case restored no DB. Seven owned container creations cleaned with zero residue. Evidence: `/private/tmp/vibeeasy-386-native-pair.log`.
- **Unknown-effect proof:** real PostgreSQL current/staged/ready and response-loss assertions passed; native interrupted multipart intent passed without blind recapture. Supplemental native receipt selections remain **failed**, as recorded above; they are not substituted with mocks or weakened. The original coherent restore invariant is already covered, so no new test/code change was needed.
- **Checks:** `check:architecture`, `docs:check` and `git diff --check` passed. Fresh full `pnpm check` and destructive hosted recovery were not run: no product/test code changed, and existing native + PostgreSQL boundaries answer the minimal invariant. Direct private R2 integrity verification did run; no cloud fixture or human compute was created.
- **Product defect task needed?:** no confirmed source-coherence defect supports a repair. Historical cause stays unknown. Supplemental native deadline failures remain unresolved evidence here for subsequent diagnosis; this audit closure does not certify them green or waive release acceptance.
- **Debug residues:** owned scratch script removed; no raw archive or extracted human source was written to disk. PostgreSQL clients and test fixtures settled. Native teardown verified zero residue across 8 + 4 + 7 owned creations; pre-existing local PostgreSQL was preserved. Only the seven private bounded logs named above are intentionally retained for reproducibility. No logs/probes/bypass/configuration changes remain in product/test code.
- **Docs impact:** task evidence, queue and documentation-index execution status only; no architecture, public contract, starter, configuration or testing-policy change.

**Next executable: resume Task 393 integrated closure.**
