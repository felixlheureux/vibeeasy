# Task 488 — Bound autosave storage without deleting referenced source

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [487](487-source-flush-before-idle-retirement.md)
**Open questions:** none

## Goal

Reclaim expired source revisions and unreachable blobs while preserving every recoverable or in-use source tree.

### Why now / dependency

Execute after 487 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/development-source/retention.ts (new narrow service)
- apps/platform/src/development-source/ledger.ts and r2-store.ts
- packages/db/src/schema/source-revisions.ts if reference/cleanup claim is not yet present
- apps/platform/src/sandbox/project-sandbox.ts bounded cleanup scheduling after 487 retires ProjectMaintenance
- packages/config/src/policy.ts

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Storage growth is bounded under the retained-source policy and referenced files survive all races. Do not build a history UI, global dedupe or distributed storage service.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [487](487-source-flush-before-idle-retirement.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/resource-naming.md](../docs/resource-naming.md)

### Current implementation / starting map

- apps/platform/src/development-source/ledger.ts and r2-store.ts — introduced in 474–475
- apps/platform/src/sandbox/project-sandbox.ts — 477/487 runtime scheduler; no revived ProjectMaintenance
- packages/db/src/schema/source-revisions.ts — revision/attempt/reference state
- packages/config/src/policy.ts — product history/storage allocations
- apps/platform/src/projects/source-archive.ts and deployments/builder.ts — reader/reference admission

**Known-good pattern:** Reuse Project-scoped transactions, save attempt identity and existing runtime alarm. Implement bounded mark/delete batches with explicit claims, not an always-on global GC service.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Read Restic read/write/delete ordering and R2 list/delete consistency in 471. Borrow reachability and exclusive deletion, not a packfile/chunk/index subsystem. Verify R2 delete batch bounds from current Workers API.
- **Configuration:** QuotaPolicy owns retained revision count/age and source storage allocation; RuntimeConfig owns batch size/scheduling. Correctness fencing is not a TTL knob.
- **Applicable rules → owner → observable proof:** Untrusted manifests must validate before reachability use; provider keys remain Project-scoped and server-generated. Preserve cleanup's secondary-error precedence.

### Locked decisions / invariants

- Always retain latest completed source, every checkpoint/deployment reference, and unsettled save/read/materialization references. Retained revision manifests protect every file blob they reference, including unchanged files shared across revisions.
- Recent autosave retention follows the explicit time-sampled count/age policy below; keep it separate from referenced checkpoints. No bucket lifecycle expiration on shared live blobs.
- GC cannot race a publication or reader admission through check-then-delete. Prefer cleanup only for a cold/inactive writer under a Project cleanup claim; enforce revision read pins/serialization and drain unsettled attempt ownership before deletion. A time-based grace period alone is not correctness.
- List only trusted Project prefixes with pagination and bounded work. Mark eligible rows first, delete immutable owned objects, then settle metadata; retries converge after unknown delete. Never delete another Project, credentials, current production artifacts or in-flight objects.
- Keep pending/orphan uploaded objects until attempts are settled and late writes cannot publish; reconcile late arrivals in a later sweep. Explicit Project reset uses the same ownership safeguards rather than whole-bucket deletion.

**Initial allocation decision:** retain latest unconditionally plus at most 19 unpinned historical revisions from distinct earlier UTC-hour buckets within the preceding 24 hours: choose the newest eligible revision in each bucket, exclude latest's bucket, then take the 19 newest nonempty buckets. Break equal publication times by the stable revision ordering. Use committed publication time and one recorded cutoff per sweep; rows exactly 24 hours old are ineligible for this additional set. Protected checkpoint/deployment/attempt/reader references remain unconditional roots. This yields useful time-spread history under rapid saves without promising 24 hours of undo or adding a history UI. Checkpoint/deployment references and unsettled attempts/readers remain protected regardless of age/count. This is a modest starting product allocation in QuotaPolicy, not a hard deletion deadline or provider guarantee; report when protected references prevent reclamation.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Cleanup protects latest, referenced and in-use revisions and their shared blobs, bounds pagination/deletion, and converges after unknown deletes without racing readers or late publication. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (delete bounded unreachable data) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove cleanup races and cost bounds) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| GC sees unsettled upload or reader | Defer deletion; preserve refs and return a bounded next action. |
| Deletion response lost | Inspect/retry the immutable deletion under the same claim; do not remove metadata early. |
| R2 listing/read fails midway | Retain durable progress/cause and stop the batch; absence from a partial page is never unreachability. |
| Writer starts during cleanup | Admission fencing prevents unsafe overlap; do not delete a newly reused blob based on stale reachability. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Define reference and retention admission

**Deliverable and implementation:** List all source readers/writers and durable refs. Choose the minimal Project cleanup claim/reader pin model that atomically excludes unsafe deletion. Implement the specified hour-bucket selector in QuotaPolicy with deterministic tie/cutoff behavior; record checkpoint/deployment refs as unconditional roots.

### Milestone 2 — Delete bounded unreachable data

**Deliverable and implementation:** Compute manifest reachability within bounded pages/batches for one Project. Delete expired unreferenced manifests and unreferenced file blobs only after protected refs/attempts settle. Persist progress and actual deletion outcomes so interruptions do not imply success.

### Milestone 3 — Prove cleanup races and cost bounds

**Deliverable and implementation:** Exercise concurrent save publication, download/build read, checkpoint pin, writer restart, paginated listing and response-lost delete. Test hundreds of rapid saves, sparse hours, equal timestamps, the exact age cutoff, an old latest revision and protected pins beyond the allocation. Verify retained-byte/R2-operation counters and no idle hot loop or bucket-wide scan.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/resource-naming.md](../docs/resource-naming.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-retention.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/source-retention.runtime.test.ts
```

Real PostgreSQL concurrent transactions prove admission/reference exclusion; Workers/R2 runtime proves pagination/delete/late-stream boundaries. Count operations for no-op and one changed file; no performance benchmark campaign.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`488-source-revision-retention-and-cleanup`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

