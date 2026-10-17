# Task 474 — Store immutable source files and complete manifests in R2

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [473](473-native-source-capture.md)
**Open questions:** none

## Goal

Persist and read checksum-verified source revisions through one bounded R2 adapter.

### Why now / dependency

Execute after 473 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/development-source/r2-store.ts (new canonical adapter)
- apps/platform/src/development-source/store.ts (narrow port if needed)
- apps/platform/src/env.ts / composition only where required

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Immutable objects/manifests can be written and verified through the port; do not advance the Project head or schedule saves.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [473](473-native-source-capture.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/resource-naming.md](../docs/resource-naming.md)

### Current implementation / starting map

- apps/platform/src/sandbox/source-backup-store.ts — current streaming/error/verification owner
- apps/platform/src/development-source-backups/record.ts — old archive identity
- apps/platform/src/env.ts and scripts/wrangler-config.ts — existing private R2 binding
- apps/platform/src/development-db-snapshots/r2-store.ts — existing narrow store pattern

**Known-good pattern:** Reuse streaming cancellation, existing R2 binding/config and accountable diagnostic capture; retain 462's late-stream error fidelity.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Recheck R2 put stream/checksum/onlyIf/null semantics, strong consistency and the caveat for unknown in-flight writes from the parent sources. Check actual Worker memory/subrequest bounds against the repository limits.
- **Configuration:** Existing source allocations and bounded transfer concurrency; bucket coordinates belong to EnvironmentConfig. No new public bucket or R2 lifecycle rule on referenced blobs.
- **Applicable rules → owner → observable proof:** Use one provider adapter with original causes retained and targeted redaction; business publication does not occur in REST/MCP/native code.

### Locked decisions / invariants

- Write immutable Project-scoped full-file objects and complete canonical manifests. The adapter derives object keys; neither callers nor manifests supply cross-Project storage addresses.
- Upload verified file objects first, manifest last. No R2 latest pointer or declaration of business completion; 475 owns publication.
- Provide SHA-256 to the R2 put API and validate size/hash on reads. ETag is transport identity, not a universal content digest.
- Bound files and upload concurrency before allocation. Use streamed Response bodies/backpressure through the native adapter; no base64 bundle or full source tree in Worker memory.
- No account-wide S3 credential in a container. Prefer Worker R2 bindings; if native transfer uses a private capability, it is attempt/object scoped and cannot read/delete unrelated source.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [x] AC1: Project-scoped immutable file objects are checksum-verified before the complete manifest is written; bounded reads reject missing, altered or cross-Project objects without advancing business state. Every locked decision and named milestone remains required.
- [x] AC2: Milestone 2's concrete deliverable (implement exact bounded reads) is implemented through the canonical owners and proven.
- [x] AC3: Milestone 3's concrete deliverable (prove unknown outcomes at the r2 boundary) is implemented through the canonical owners and proven.
- [x] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [x] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [x] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Put outcome unknown | Inspect expected immutable key/checksum; retry same bytes convergently when appropriate, never publish until verified. |
| Conditional put returns null | Existing object must match expected identity/integrity before reuse; otherwise terminal corruption. |
| Manifest uploaded but SQL unavailable | Leave unreferenced immutable data for 475/476 reconciliation; never pretend the save completed. |
| Read interrupted or consumer aborts | Propagate first failure and cancel owned streams; no empty-file success. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Implement immutable writes and deduplication

**Deliverable and implementation:** Reuse a blob only when its Project key, size and expected checksum match verified evidence. Handle conditional put returning null explicitly. A no-op source revision performs no duplicate writes. Do not perform an unconditional HEAD for every known unchanged file each save unless integrity evidence actually requires it.

### Milestone 2 — Implement exact bounded reads

**Deliverable and implementation:** Read a selected manifest by trusted identity, parse/hash/validate before following file references, then stream each file with size/hash checks. Missing/corrupt objects remain concrete failures, not a fallback to template/checkpoint. Stream failure after headers preserves the initiating cause and cancellation.

### Milestone 3 — Prove unknown outcomes at the R2 boundary

**Deliverable and implementation:** Inject put commits then response lost, precondition conflicts, late stream errors, checksum mismatch and cancellation. Reconcile immutable object identity; orphan bytes may remain until 488. A retry never overwrites different content under the same hash.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/resource-naming.md](../docs/resource-naming.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

```runner-validation
{"checks":["complete"]}
```

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/source-revision-store.runtime.test.ts
```

Use workerd R2 bindings for binding behavior and targeted fault injection for ambiguous responses; 490 confirms actual hosted R2 behavior. Record bytes/calls without logging customer contents.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`474-r2-source-revision-store`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

### Completed local evidence — 2026-10-17

- Base/branch/upstream: clean `main` at `faec04b2`, tracking `origin/main`; no unrelated index, worktree, untracked files or owned processes at admission. Predecessor 473 is complete and pushed. The old DirectoryBackup path stays active until later cutover.
- Added the unselected `R2SourceRevisionStore` over the existing private source binding. It derives internal Project/digest keys, serially uploads bounded staged file streams with R2 SHA-256 and conditional writes, verifies stored bytes, then writes and verifies the canonical manifest. It exposes exact selected manifest/file reads. It has no SQL head or R2 latest pointer.
- Focused local proof: `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/source-revision-store.runtime.test.ts` passed 6/6 on source blob `a79d188f78b4fe0becc516369623c3f7e531d66f` and test blob `ccbef1c5083676bdc959fe25268aa05f0560dab6`. The first sandboxed attempt could not bind localhost; the authorized unsandboxed rerun reached workerd. A first injected proxy failed due to native receiver binding and was corrected. Workerd printed disconnected-reader diagnostics for injected failed streams despite test exit 0. `tsc --noEmit` and Biome focused checks passed on the final source/test candidate.
- The [parent ledger](471-background-source-autosave-plan.md#implementation-handoff-and-acceptance-ledger) maps candidate cases and outstanding external ownership. Cloud R2, SQL publication and integrated hosted proof remain with later tasks. No deployment, provider fixture or shared resource changed.
- Dependency decision: Reused the existing Worker R2 binding, canonical manifest/Zod policy, Node SHA-256 streaming and `FixedLengthStream`; no S3 credentials or new provider client. The pinned Worker API exposes `put(..., { onlyIf, sha256 })`, conditional null and object SHA-256 metadata. [Cloudflare R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) documents those semantics; [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/) documents binding read-after-write consistency. A lost response is still treated as unknown until exact-key inspection. ETag is not used as a content hash.
- Managed local acceptance: the runner executed `corepack pnpm check --summarize` on input digest `dc01e06db9bf6acac3219ea25486da4ef565f053897c9c2d4cdbb0e8711aeafa` (identical start/end), exit 0, 40/40 tasks successful, 35 executed and 5 qualified local cache hits, no failed tasks. The saved report is `.turbo/runs/3Kq2ht0qUB3P76kwLipCrRG9QVw.json`; terminal evidence is `validation-1-complete-terminal.json` in the runner-owned task session. The platform Worker test lane passed within that gate. No hosted/provider proof is claimed. Completion evidence, AC status and queue changes are metadata closeout after the validated source/test candidate.
- AC1–AC3: the six focused Worker cases and complete gate prove immutable Project-scoped file/manifest storage, selected bounded reads, checksum failures, conditional null and lost-response convergence. AC4: the parent 471 ledger names each fault and observation; no later child is claimed. AC5: diff review found no new binding, public provider type, SQL head or latest pointer; existing DirectoryBackup callers/tests remain intact. AC6: focused TypeScript/Biome/architecture/docs checks and the runner complete gate passed. No owned process or temporary probe remains. Open questions: none.
