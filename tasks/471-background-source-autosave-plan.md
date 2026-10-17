# Task 471 — Durable background source saves and releases from saved revisions

**Preview scope update — 2026-10-14:** [505](505-hosted-preview-removal-plan.md)'s 506–512 implementation is published; 513 retired development preview resources but its retained-product acceptance remains suspended. All children here consume the preview-free baseline without claiming that suspended acceptance passed. Retain optional local app/browser writers; no hosted preview or compatibility layer is preserved. Historical audit observations below identify inspected code, not instructions to recreate deleted paths.

**Status:** Planned, 2026-10-14. **Priority:** P0 source durability. **Parent plan; not executable.**
**Queue:** [README.md](README.md) alone owns current execution order, admission and holds. The child map below records scope and technical dependencies, not a second queue.


## Assignment and completion contract

This parent is a design/acceptance index, not an executable task. Children follow [task-authoring](../docs/task-authoring.md) and [TEMPLATE.md](TEMPLATE.md), including no-open-question completion and verified commit/push delivery. Preserve each child's detailed failures, assigned proof and human deferrals. Parent closure requires its named child outcomes and integrated acceptance; a planning edit does not certify implementation.

## Human decision and limits

Keep development compute and hosting on Cloudflare. Replace checkpoint-dependent source durability with asynchronous, coalesced file saves to R2. A checkpoint flushes and pins one saved source revision, then queues the existing deployment workflow. Builds consume that immutable remote revision in deployment-scoped compute. Autosave does not publish, stop local application processes, snapshot the container, preserve processes or copy dependencies.

Development database snapshots are removed completely in this redesign. They are not retained as an optional or disabled capability. Remove their code, schema, resources, configuration and obsolete documentation. Preserve warm local D1 during ordinary use; after compute replacement, recreate it from current source migrations and optional seed data, reporting the reset. Production D1 behavior remains independent. Any future snapshot feature must be researched and designed against the project state at that time; keep no stubs, reserved tables, bindings or legacy guides for it.

**Human-authorized clean replacement:** all existing VibeEasy development data and affected resources may be deleted and recreated if simpler, including old Projects, snapshots, source/checkpoints, build artifacts and development database contents. A full VibeEasy development stack reset is allowed when simpler. No data preservation, old-checkpoint importer, compatibility reader, dual write, legacy migration or parallel old architecture is required. Delete obsolete feature code and docs, including dedicated old task/history copies; repair links instead of archiving legacy instructions. Existing Git history is sufficient and is not rewritten. This supersedes earlier preservation clauses for obsolete development artifacts. Keep concurrent unrelated repository work, production and other accounts outside the reset. Authoring these tasks does not perform the reset; 491 removes the feature, 492 resets resources, and 489 initializes/deploys the clean replacement.

Here, development data includes Live releases and app D1 databases belonging to Projects in the VibeEasy development environment. They may also be discarded during the reset; preserving production D1 behavior during normal operation is not a requirement to retain those old dev fixtures. The separate production environment remains outside this reset.

## Audit baseline and confirmed change sites

Inspected `vibeeasy/platform` main at `81c8699067ec080c54dd80a96a5bf990e3aff4f0`, plus current official sources below. This is code/document research, not runtime proof. Re-read main and 450–470 before implementation because those tasks deliberately change the same error/scheduling boundaries.

| Current behavior / exact starting owner | Required change / owner |
| --- | --- |
| `AGENTS.md` §§6–7,20 and `docs/architecture.md` deliberately make uncheckpointed edits ephemeral; recovery selects the source+D1 checkpoint pair | Replace those implemented contracts with file autosave and explicit unsaved-window semantics as consumers change; final reconciliation in 489 |
| `ide/service.ts` `HeadlessIdeService.admitted` marks mutable activity even for reads that prepare compute; `sandbox/project-sandbox.ts` `writeSource`, `runCommand`, `startRole` and (at the historical baseline) preview `fetch` mark continuity dirty | Distinguish human/runtime activity from source dirtiness; cover real source writers, uncertain commands and background writers (478) |
| `sandbox/project-maintenance.ts` `due`/`alarm` only checkpoint before retirement; `sandbox/maintenance.ts` calls the heavy checkpoint service | One durable autosave schedule with bounded failure rescheduling, then source flush before retirement (477,487); preserve 454's failure classification |
| `sandbox/workspace.ts` `prepareLocalCheckpoint` stops dev/semantic roles; `ProjectSandbox.backupSource` commits/stages Git, checks clean state and archives the whole directory via DirectoryBackup | Bounded source-only capture, immutable changed-file upload, no network-length source lease and no local application stop (473–478,483) |
| `development-source-backups/{record,service}.ts`, `sandbox/{source-backups,source-backup-store}.ts` and `packages/db/src/schema/development-source-backups.ts` encode tar+zstd/Git backup identity | New small source-revision store/ledger; remove the obsolete DirectoryBackup path at cutover (472,474–476,489) |
| `ide/development-checkpoints.ts` `currentForHydration`/`resolveForRestore`, `ide/workspace-source.ts` `currentCheckpoint`, `sandbox/source-continuity.ts` and `workspace.ts` restore checkpoint pairs or block on uncovered work | Hydrate latest completed autosave, preserve existing local work, distinguish possible unsaved loss from corrupt durable data (481) |
| `deployments/builder.ts` sets `databaseRequired = checkpoint.snapshotId !== null`; `deployments/service.ts` skips database/migrate when `!checkpoint.snapshotId` | Persist source-derived database applicability independently of snapshots, including accounts-capability implications (479) |
| `ide/development-checkpoint-service.ts`, `ide/development-db-restore.ts`, `sandbox/development-db-*.ts` couple source to SQL export/import | Remove ordinary-path snapshot dependency; keep production database behavior intact (480) |
| `deployments/builder.ts`, `sandbox/deployment-build-runner.ts`, `build-tooling/runner.mjs`, `migration-tooling/runner.mjs` require backup/Git identity and read migration source through Git | Build and select migrations from verified saved manifest bytes; Git SHA is no longer release authority (482) |
| `projects/source-archive.ts` and `http/control-panel-source-archive.ts` download latest checkpoint tar; dashboard converts it to ZIP | Download latest saved revision without compute, through one bounded ZIP stream; update the UI/protocol and retire converter-only code (484) |
| `contracts/workspace.ts`, Project projection `checkpoint_available`, MCP guidance and dashboard Working/Code presenters equate checkpoint with saved work | Separate autosave status/revision from checkpoint/release and expose failures truthfully (485,486) |
| Existing cloud source-integrity, Git recovery, app checkpoint/DB recovery, production release and checkpoint download journeys prove the old contract | Replace only superseded assertions with stronger source-only invariants; retain real provider, isolation and error evidence (490) |

Paths below are repository-relative; unqualified backend paths in this table begin at `apps/platform/src/`. No task may cite this table instead of reading the actual current functions/callers.

## Backend redesign integration

[514](514-backend-simplification-plan.md) owns cross-domain simplification. Consume 526's proven command ownership, 519–522's supported short database scopes, and complete Project archival removal 515/516. 473/476/477 must prove bounded resource pressure and honest save age; 483/485/486 distinguish durable bytes from verification, queued release and Live. 487 no longer implements archival; 488 samples useful history across time. Existing source/production isolation and 492/489 reset limits remain unchanged.

## Locked architecture

### Files, manifests and one business pointer

R2 stores immutable full-file bytes and complete revision manifests. PostgreSQL remains the existing control-plane business authority: Project ownership, the latest completed source revision, active save intent/writer epoch, checkpoint references and deployment references. DO storage owns scheduling/native receipts, not another competing latest-source pointer. Do not add an R2 `latest.json` authority alongside PostgreSQL.

Use Project-scoped content keys, e.g. `projects/<internal-id>/source/blobs/<sha256>`, and immutable manifest keys derived from a canonical manifest hash. The Worker constructs keys from authorized Project identity; container output never selects a bucket, another Project or arbitrary object key. Only missing/changed file bytes are uploaded; every manifest describes a complete tree, so recovery needs no patch replay. One file is one blob in v1: no chunker, packfile engine, FUSE mount, Git server, global deduplication or filesystem service. Use current private source/artifact bindings. The old shared development bucket may be emptied/deleted and recreated under the new owner; do not migrate old dev contents or keep a parallel bucket to preserve them. Task 492 owns this clean reset.

Illustrative internal shape (not a second public DTO):

```ts
type SourceManifestV1 = {
  format: "vibeeasy-source/1";
  entries: Array<{
    path: string;                 // normalized relative path; unique and sorted
    sha256: string;               // file bytes, not an R2 ETag
    size: number;
    executable: boolean;
  }>;
};
```

Persist source, assets, configuration, package/lock files and migrations. Keep `.git`, dependencies, generated build/cache files, local D1, runtime secrets and capture staging out of the durable tree. Git remains an optional local editing aid; do not stage, commit or reset the agent's index to save files. On cold recovery initialize a local baseline for diff/status without pretending its Git history was preserved. Remove the existing end-to-end Git-history-survival guarantee explicitly. Durable revisions provide source history; do not invent a second Git-history backup.

V1 handles regular files and executable bits, including empty files. Reject source symlinks, special files, unsafe paths and unsupported names with actionable errors rather than following them, silently omitting them or allowing project-root escape. Empty directories are not release inputs; document that they are not preserved. Use the existing source archive limits as the initial ceiling (4,096 entries, 8 MiB/file, 32 MiB total, 4,096 path bytes), consolidate ownership in config, and do not silently increase them. Define platform exclusions separately from `.gitignore`: Git ignore rules may be discovery hints, but must not silently drop user source/assets or previously saved paths. Required project inputs cannot be hidden by an ignore-file change. Explicit excluded-path policy and a reported inclusion error beat an incomplete success.

### Save publication, restart and fencing

```ts
const attempt = await ledger.claim(projectId, writerEpoch); // short transaction
const capture = await runtime.captureSource(attempt);       // bounded local staging
await store.ensureFileObjects(projectId, capture);          // immutable bytes + checksums
const manifest = await store.putManifest(projectId, capture.manifest);
await ledger.publish(attempt, manifest);                    // short fenced transaction
await runtime.releaseCapture(attempt);                     // cleanup is secondary
```

No PostgreSQL transaction or runtime mutation admission spans R2 upload. Record the attempt before external work, then publish only a fully uploaded, checksum-validated manifest. The SQL publication checks Project ownership/active state, writer epoch, attempt identity and sequence; a late old writer cannot replace newer source. The same attempt is reconciled after an ambiguous response. A successful R2 PUT is not successful business publication; inspect the attempt after an unknown DB commit. A missing object is not proof that an earlier unknown PUT cannot still complete. Content-addressed immutable retries are convergent; arbitrary source edits/exec are not automatically replayed.

Only one save attempt per Project is actively promoted at a time; coalesce newer dirty work behind it. Record observed/captured mutation generation separately from published generation. An older upload completing must not mark later edits saved. Background writer activity can make the live tree newer than the most recent scan: expose observed coverage and last completed save honestly, not a claim that every byte currently on disk is durable.

### Capture and execution concurrency

Background capture copies bounded file bytes into an attempt-owned staging area outside source/dependencies and computes hashes while reading. Upload that captured content, never re-read mutable working files under an earlier manifest. Check file identity/size before and after reads; recheck inventory and dirty generation; a detected mutation remains pending for a later attempt. Detect same-size changes and do not trust mtime, Git index cleanliness, `assume-unchanged`, watcher delivery or cached status as integrity proof. The full bounded source inventory is the correctness fallback; Git is only an optimization.

Provide a narrow generation-bound read/capture lane, not a second mutating command API. The resumable execution established by 494–499 owns foreground mutation admission; autosave uses 496's independent capture lane and must not wait for the command's whole duration or pause/kill it. Capturing while a command runs may save a stable observed file set, but does not certify an application-level multi-file transaction or command completion. Busy/changing files remain pending; never label a partial/truncated scan as a complete revision. The native helper's output is untrusted data and byte integrity must be verified by the trusted receiver. A foreground source edit racing capture remains dirty. New commands cannot starve all prior completed edits indefinitely; 478 proves a prior edit is remotely saved while a later long command is still running.

A manual checkpoint uses a bounded capture boundary with 496's runtime source-mutation admission to select its target. It may wait for an admitted foreground mutation to settle; it must not stop HMR/semantic roles merely to upload. New edits after target capture are allowed and remain pending. A checkpoint may fail with a concrete busy/capture reason when source keeps changing; it cannot silently pin an older revision. Do not claim a filesystem-wide instantaneous snapshot or atomic arbitrary shell transaction.

### Scheduling and cost

Follow the [request-budget configuration contract](../docs/configuration.md#planned-workspace-request-budgets). Existing children own implementation; 529 integrates local counts after 503 and before 492, and 504-Q owns hosted request/duration confirmation. A clean warm workspace without a known active writer is not permission for periodic scanning. Keep finite native-work holds distinct from source scans and remove application scheduling after cold settlement.

Move source scheduling into `ProjectSandbox`, the sole runtime owner established by 496. Consolidate its existing runtime-work deadlines and source/idle deadlines in one durable alarm dispatcher. 477 transfers autosave scheduling, 487 transfers the last retirement caller and deletes the retired maintenance implementation and active binding; 503 prepares provider resource retirement and 492 performs it. Separate source-save due time from activity/retirement due time and always arm the earliest due event. Persist dirty intent before potentially uncertain mutation, coalesce after completion, and run bounded periodic reconciliation only while the workspace is already active. No scanning/cold startup just to autosave; no perpetual per-Project alarms after retirement. A watcher may accelerate discovery but is never sole authority. Distinguish recoverable retry with bounded backoff from terminal/quota/source-path blockers; retain the latest completed revision and surface actual causes. Preserve Task 454's anti-storm work.

Initial code-owned scheduling targets: 2-second trailing debounce, a 15-second maximum postponement while dirty, and a 15-second scan while active writers may change source. These are product defaults to validate, not provider deadlines or guaranteed recovery-point objectives. Cloudflare alarms may be delayed and outages can extend the unsaved window. RuntimeConfig owns timing/concurrency; QuotaPolicy owns bytes/counts/retained-history allocation; correctness fencing/format are not environment switches. One bounded upload worker initially; increase only for a demonstrated need. Record scans, files/bytes considered, files/bytes uploaded, R2 calls, save duration and age of the last successful save without source/path-as-metric-label leakage. No repeated full-archive upload per edit and no Sentry event per harmless no-op scan.

### Checkpoint, deployment and development DB

Checkpoint targets a captured source revision, waits for its durable publication, then records an immutable Project-owned reference and the existing unique deployment intent in one short SQL transaction. If it was already saved, pin the same revision without uploading it again. If compute is cold and there is no known pending uncertainty, pin the latest complete save without waking a workspace; if newer work might be pending, inspect/reconcile and report that uncertainty instead of presenting older source as current. Checkpoint failure never changes current production. Workflow delivery after commit is reconciled through existing deployment intent ownership.

Persist `databaseRequired` from validated selected source plus authorized Project capability, independently of any dev snapshot. Preserve the production database/migration/publish/health/activation path. Build manifests, SQL migration bytes/checksums, artifact fingerprints, health input and publication provenance all refer to the pinned revision. Build compute must work after the interactive container is destroyed. Never query latest source during a retry of a pinned deployment.

Only the newest completed autosave is canonical recoverable Working state; checkpoints keep immutable historical references. A crash can lose edits not yet saved. Do not advertise zero loss or downgrade known pending loss to clean recovery. Already durable bytes remain recoverable even if the last save/checkpoint fails. Live local files are not overwritten merely because their continuity probe failed; require authoritative physical-generation loss before fresh restore. Missing/corrupt durable objects are errors, never permission to restore an old checkpoint/template.

### Development cutover and retirement of old code

Foundations may land as unselected capabilities with focused proofs, but do not deploy a partially wired redesign or introduce runtime compatibility/dual-write modes. Keep default execution green by adapting the canonical owner when each consumer changes; if an intended child requires an independently reviewable prerequisite, split before coding rather than carrying a broken gate. After 488, Task 491 deletes the snapshot capability/schema/config/obsolete docs, Task 492 clears/recreates affected development infrastructure, and Task 489 removes remaining superseded source-backup code and deploys the clean replacement. No old development data or legacy documentation must survive this cutover. No production rollout is authorized by this task series.

For downloads, serve a bounded streaming ZIP of a selected saved revision directly from R2 through the existing authorized endpoint/BFF. Reuse the existing pinned `@zip.js/zip.js` where supported; stream entries with backpressure and no workspace start, full archive buffer, private cache or new archive-rendering service. The old browser tar+zstd conversion is obsolete after this protocol change. This intentionally supersedes the old checkpoint-only/server-ZIP prohibition for this redesigned source export; it is not a general UI rewrite.

For unpinned history, retain latest unconditionally plus at most 19 unpinned historical revisions from distinct earlier UTC-hour buckets within the preceding 24 hours: choose the newest eligible revision in each bucket, exclude latest's bucket, then take the 19 newest nonempty buckets. Break equal publication times by the stable revision ordering. Use committed publication time and one recorded cutoff per sweep; rows exactly 24 hours old are ineligible for this additional set. Protected checkpoint/deployment/attempt/reader references remain unconditional roots. This yields useful time-spread history under rapid saves without promising 24 hours of undo or adding a history UI. These are initial QuotaPolicy allocations; unsettled attempts/readers can defer reclamation. Task 488 owns safe cleanup: no blob deletion while it is reachable or an unsettled attempt/reader can still need it; no broad bucket expiry on shared referenced blobs. Prefer maintenance on cold Projects with explicit fencing to a new global GC service. Removing a local capture is not evidence that an upload or native process settled.

## Research checked 2026-10-14

| Evidence and exact question | Finding | Implementation consequence |
| --- | --- | --- |
| [Restic design: read/write ordering](https://github.com/restic/restic/blob/master/doc/design.rst#read-and-write-ordering) | A published snapshot references existing tree/data blobs; readers resolve snapshot before its data; deletion needs exclusion from concurrent use | Borrow immutable bytes + manifest-last publication, not Restic's pack/chunk/encryption engine or trust assumptions. VibeEasy container output is untrusted. |
| [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/) | Strong read-after-write/list/delete; conditional writes atomic; an absent key does not settle an in-flight unknown write | Immutable uploads can be reconciled; business head is one fenced PostgreSQL transaction, not a multi-object R2 transaction |
| [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) | `put` accepts streams/checksums and returns null on failed conditions; body reads can fail late | Stream bounded files, validate checksum, handle precondition null and late read failure, do not treat ETag as SHA-256 |
| [DO alarms](https://developers.cloudflare.com/durable-objects/api/alarms/), [SQLite storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) | One alarm per DO, at-least-once delivery, bounded provider retries; alarm delivery can be delayed | Durable coalescing, earliest due event, application retry classification; no hard 15-second loss guarantee |
| [Worker context lifetime](https://developers.cloudflare.com/workers/runtime-apis/context/), [DO rules](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/) | HTTP waitUntil is bounded after response/disconnect; timers/shutdown hooks are not durable work ownership | Existing DO alarm/receipt owns progress; waitUntil only accelerates admitted work, never its sole persistence |
| [Git status](https://git-scm.com/docs/git-status), [ls-files](https://git-scm.com/docs/git-ls-files) | Index/worktree/untracked are distinct; exclusions and NUL-safe parsing matter | Plain git diff cannot be the complete save inventory; do not stage the user's index or run hooks/filters to save |
| [Node 24 filesystem API](https://nodejs.org/docs/latest-v24.x/api/fs.html) | Watch behavior has platform/event caveats; file reads/copy need explicit error and bound handling | Periodic bounded inventory and stable staging; watcher is only a hint, not a durability receipt |
| [PostgreSQL locks](https://www.postgresql.org/docs/current/explicit-locking.html) | Row locks serialize conflicting changes in transactions | Reuse Project-scoped transaction/constraint patterns, never hold transactions across native/R2 I/O |
| [R2 pricing](https://developers.cloudflare.com/r2/pricing/) | Standard storage $0.015/GB-month, Class A $4.50/million, B $0.36/million, account-wide free allowance | Count real upload/read operations and retained bytes; unchanged files/no-op scans must not produce revisions |
| [zip.js ZipWriter](https://gildas-lormeau.github.io/zip.js/api/classes/ZipWriter.html), [writer options](https://gildas-lormeau.github.io/zip.js/api/interfaces/ZipWriterConstructorOptions.html) | Web Streams input/output is supported; buffering, compression and partial-finalization behavior require explicit handling | Reuse the pinned library for bounded sequential ZIP export; verify installed 2.23.0 types and Worker build. Current website docs are not a version-pinned compatibility claim. |
| Repo dependencies and adapter callsites | `@cloudflare/sandbox` 1.0.0, Wrangler 4.147.0, Node 24, Drizzle ^0.45.3; `native-files.ts` consumes `Files.readFile` as Response/body stream; dashboard ZIP library 2.23.0 | Revalidate installed lockfile/native types rather than infer from newer website docs. Upstream tag `v1.0.0` was not available during research, so no claim that an upstream tagged SDK source was verified. |

These are normative facts/source evidence, design choices, or explicitly stated limits; no performance measurements or hosted compatibility are claimed. Child research must answer only remaining mechanism questions. No prototype campaign, provider migration or new filesystem dependency is authorized.

## Execution map

| Task | Single outcome |
| --- | --- |
| [472](472-source-revision-format-and-policy.md) | Bounded file-manifest identity and inclusion policy |
| [473](473-native-source-capture.md) | Stable bounded native file capture |
| [474](474-r2-source-revision-store.md) | Immutable streamed R2 objects/manifests |
| [475](475-source-revision-publication-ledger.md) | Fenced SQL publication and exact revision selection |
| [476](476-background-source-save-service.md) | One autosave attempt from capture through publication |
| [477](477-durable-source-autosave-scheduling.md) | Durable coalescing without alarm storms or cold wake |
| [478](478-source-mutation-and-command-autosave.md) | Every real source-writing route schedules/covers work |
| [479](479-production-database-applicability-without-dev-snapshot.md) | Production database decisions independent of snapshots |
| [480](480-disposable-development-database-recovery.md) | Local development DB no longer gates source durability |
| [481](481-workspace-recovery-from-latest-source-save.md) | Restore latest saved files without clobbering live work |
| [482](482-deployment-build-from-saved-source-revision.md) | Exact remote-revision build/migration provenance |
| [483](483-checkpoint-flush-and-pin-source-revision.md) | Checkpoint flush/pin plus existing release intent |
| [484](484-saved-source-revision-download.md) | Authorized source ZIP from saved revision without compute |
| [485](485-source-save-status-and-agent-contracts.md) | Truthful shared source-save status and guidance |
| [486](486-dashboard-source-save-visibility.md) | Dashboard autosave/pending/failure presentation |
| [487](487-source-flush-before-idle-retirement.md) | Source-aware idle retirement/compute replacement boundaries |
| [488](488-source-revision-retention-and-cleanup.md) | Bounded safe history/blob cleanup |
| [491](491-remove-development-db-snapshot-capability.md) | Remove the entire dev DB snapshot capability and obsolete docs |
| [492](492-development-db-snapshot-resource-retirement.md) | Wipe/recreate development resources and remove snapshot storage |
| [489](489-source-autosave-clean-development-cutover.md) | Retire obsolete architecture and clean development cutover |
| [490](490-source-autosave-hosted-acceptance.md) | Fresh integrated durability/release proof |

## Implementation handoff and acceptance ledger

Use [TEMPLATE.md](TEMPLATE.md) and [task authoring](../docs/task-authoring.md). Execution order is owned by [the queue](README.md); 501/502/503 are required interleaved prerequisites, not optional follow-ups. Each child has one mergeable outcome, at most three milestones and named failure/proof owners. Re-run sizing when current code differs. Do not fabricate test command selectors; use the existing package runner plus a real file path. Debug with focused checks, then one fresh required full deterministic gate on the final child candidate. Hosted proof is collected in 490 after the complete cutover; an unrun external gate is not a pass. CI currently uses workflow_dispatch; verify current triggers rather than claiming automatic CI.



472 local format/policy ledger (2026-10-17, base `f3772986` plus task diff): `manifest.test.ts` 4/4 and config 38/38 pass; complete local gate 40/40 passes. Order, byte-digest/mode/path identity and UTF-8/empty-file cases → `encodeSourceManifest`/`parseSourceManifest` → focused test → passed. Duplicate/prefix/escape/unsupported types → `canonicalSourceManifest` → focused rejection test → bounded category/path rejection, passed. Entry/path/file/tree/manifest ceiling → same focused limit test → named limit, passed. Hidden config/assets/lock/migration and four template path fixtures, nested source `dist`, ignore-file change, secret/generated/capture exclusions → `sourcePathDecision` → focused policy test → passed. The active DirectoryBackup assertions remain owned by their current tests; there is no supersession yet. Native full inventory including Git assume-unchanged and mutation races is pending 473; immutable storage/publication/recovery/hosted evidence remains with 474–490. No later child is marked complete by this ledger.

473 local capture ledger (2026-10-17, base `ea00e59880dff595d3dcc049443d148acd6a45a5` plus task diff, native image `sha256:5a2a376783ae045bc1f9c0ae60a55dcbf6108f59a4da9771fbd587250ad710b2`): `source-capture.runtime.test.ts` 14/14 passed on the real local image, 29 owned creations and zero residue. Changed/unchanged/deleted/binary/empty/mode and Git assume-unchanged → native bounded inventory, baseline comparison and complete receipt → native test → passed. Live edit/long foreground command → immutable attempt stage and passive ProjectSandbox lane → native test → passed. Same-size restored-mtime edit and overwrite/rename race → full byte hash, inode/time and second inventory checks → native test → passed with complete capture or busy refusal, never a partial manifest. Symlink or root swap → pinned no-follow traversal → native test → passed refusal. Tampered stage → bounded Files read plus receiver SHA-256 → native test → passed rejection; no R2 publication occurred. Lock contention/staging cap/oversize output → process-owned flock and quota/receipt bounds → native test → passed safe failure. DO eviction/lost return → exact receipt inspect → native test → passed; physical compute loss → generation fence → native test → passed. Exact release and owner test reset → native fixture cleanup → zero residue. `source_capture_busy` is retryable by a later scheduling owner; no source mutation or arbitrary command stop is a recovery action. Existing DirectoryBackup checkpoint assertions remain active until later cutover; no replacement claim is made here. Source upload, publication, scheduling, recovery, hosted/CI proof and release remain with 474–490; 490 owns integrated hosted acceptance. Complete local gate passed 40/40; CI remains manual `workflow_dispatch`.

474 local R2 adapter ledger (2026-10-17, base `faec04b2`, source blob `a79d188f`, test blob `ccbef1c5`, pending runner complete gate): `source-revision-store.runtime.test.ts` 6/6 passed against local workerd/R2 binding. Exact staged bytes, complete manifest-last upload, selected read and no-op reuse → `R2SourceRevisionStore.ensureRevision`/`openFile` → focused Worker selector → passed. Project-scoped key derivation/cross-Project rejection → `keys`/`readManifest` → same selector → passed. Put committed but response lost and conditional-null result → `putFile`/`verifyObject` → injected Worker boundary → passed convergence after verifying expected key; no SQL head advanced. Altered upload bytes and late source stream failure → `verifiedStream`/R2 checksum → same selector → passed rejection with no manifest. Missing file, altered manifest, late file checksum failure and consumer cancellation → `readManifest`/`openFile` → same selector → passed rejection/cancellation. Sequential uploads bound concurrency to one; canonical policy bounds file/tree/manifest bytes. The fault-injected stream cases emitted workerd disconnected-reader diagnostics while the test process exited 0; these are not claimed as hosted observations. Existing DirectoryBackup tests remain active and untouched; SQL publication, scheduling, restore, hosted R2 and cleanup remain owned by 475–490. Final complete gate is pending the runner. No cloud or shared resource changed.

475 local SQL candidate ledger (2026-10-17, base `2767e5ad`, source SHA-256 `e87a6c0d`, test SHA-256 `060d0747`, pending runner complete gate): claim, canonical manifest staging before upload, ready/head atomic publication and duplicate/lost-response inspection → `SourceRevisionLedger` → `source-revisions.integration.test.ts` on real PostgreSQL → passed. Concurrent newer claim/publication and old-generation callback → Project row lock/epoch/sequence → same test → newer head preserved. Prior-generation complete upload versus missing staging after confirmed physical loss → `reconcileHandoff` → same test → prior published before successor epoch or superseded with pending loss. Cross-Project and incomplete head/pin reference → ready-only composite SQL foreign keys → same test → rejected. Revoked membership → transition-time membership read → same test → publication denied with prior head intact. Explicit checkpoint pin and release refusal → same test → passed. Fresh migration/journal/schema alignment → existing `migrations.integration.test.ts` → passed. Final focused run passed 6/6; platform/DB type checks, architecture, docs and focused Biome passed. Runner complete gate remains pending. The old DirectoryBackup tests and active caller remain intact. No cloud, hosted R2, deployment or integrated cutover proof is claimed; 476–490 retain their owners.

475 validation repair (2026-10-17): the runner's first complete local gate failed in four historical migration fixtures using the new Project schema before migration 0033. The fixtures now use their historical columns for seeding and retained-data comparisons, add only service-required later columns where they intentionally stop before the App cutover, and keep the current hydration Project projection narrow. Affected real PostgreSQL tests passed 5/5 after repair; platform type, architecture and focused lint passed. The complete runner gate must rerun and remains unaccepted.

Each child records `case → entry/function → test command → actual state/cause/correlation → candidate → passed/failed/blocked`, with exact retained/deleted old assertions. 490 closes capture, blob integrity, SQL ambiguity, stale writer, background scheduling, normal edit, command partial/unknown, long command, recovery, optional DB, checkpoint, build, download, UI, lifecycle, GC and authorization rows. Errors preserve 450–470's original cause/phase/sink/correlation behavior, including secondary cleanup errors. No new generic error wrapper, telemetry platform or per-file source logging.

[The queue](README.md) controls subsequent runtime/shared-backend acceptance and performance work. Delete obsolete feature docs/task-history copies at implementation; do not falsify test results or claim the new architecture shipped before it did.

