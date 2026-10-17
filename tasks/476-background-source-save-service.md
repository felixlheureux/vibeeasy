# Task 476 — Run one background source save through capture and publication

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [475](475-source-revision-publication-ledger.md)
**Open questions:** none

## Goal

Coordinate a save attempt without holding a mutation lease across R2 transfer.

### Why now / dependency

Execute after 475 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/development-source/save-service.ts (new canonical application service)
- apps/platform/src/sandbox/source-save-composition.ts (new narrow composition)
- apps/platform/src/sandbox/maintenance.ts — private save operation

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

One attempt and its reconciliation work through the service; do not add periodic schedules or optional DB capture.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [475](475-source-revision-publication-ledger.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)

### Current implementation / starting map

- apps/platform/src/ide/development-checkpoint-service.ts — old orchestrator to replace, not call from autosave
- apps/platform/src/sandbox/maintenance.ts — admitted DB scope/private background entrypoint pattern
- apps/platform/src/ide/project-operation.ts and sandbox/project-sandbox.ts — 496's runtime operation/admission boundary
- Tasks 473–475 capture/store/ledger ports

**Known-good pattern:** Reuse scoped DB capabilities, native-origin/terminal correlation and authoritative Project ownership. One save service serves alarms and checkpoint flush; no separate fast/slow save implementation.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Recheck the installed native/RPC cancellation and stream ownership rules; do not assume request completion cancels or completes native upload. Background ownership uses 477, not a bare waitUntil promise.
- **Configuration:** Reuse source quotas, transfer limit and operation deadlines; no timeout increase to hide blocked capture/upload.
- **Applicable rules → owner → observable proof:** Original failure propagates to existing diagnostics; public-safe projection is 485. REST/MCP/UI never compose this sequence independently.

### Locked decisions / invariants

- Claim → capture → upload changed blobs → manifest → fenced publish; only published is saved. Empty/no-change captures do not create needless new revisions.
- Native staging, transfer and publication have independent observed outcomes; exact attempt identity survives lost responses. Reuse same immutable capture when valid, never replay arbitrary user commands.
- New edits during upload remain pending. Publication covers only captured generation, not whatever dirty counter exists when upload finishes.
- The transfer is independent of the initiating HTTP request and foreground mutation lease. Background reads do not hydrate cold compute or stop local application processes.
- Cleanup is attributed and secondary. A cleanup or diagnostic sink failure cannot erase a completed save or replace its initiating failure. Save failure remains inspectable without a working container.

### Short database lifetimes

Use the connected owner delivered by [519–522](522-retire-custom-postgres-client.md). Perform authorization/claim in a short SQL scope, close it before waiting for runtime admission, native execution, capture or R2 I/O, and open a fresh short scope for reconciliation/publication. Carry only server-constructed immutable IDs/capabilities/epochs; recheck membership where required and generation/intent predicates at the durable mutation. Neither a live Database handle nor a carried authorization result is permission to commit stale work. Prove a held native/provider response retains no SQL client/transaction and a changed membership/generation cannot publish.

### Resource pressure and honest save age

Use one bounded capture/upload attempt and coalesce dirty notifications; avoid a backlog proportional to edits or an unbounded scan/retry loop. Define disk/staging/log allocations and CPU/time budgets in the existing policy owners. Under resource or provider failure, retain last completed revision/time, pending coverage and classified cause; report growing save age. The normal maximum postponement is not a guaranteed recovery window during outages or continuous instability. Prove a previous completed edit can save during a later long command, and CPU/output/disk pressure yields either progress or an explicit bounded blocker without permanently locking reads/repair.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [x] AC1: A save moves through claim, stable capture, upload and fenced publication without holding mutation admission across transfer; later edits remain pending and failed saves retain their exact evidence. Every locked decision and named milestone remains required.
- [x] AC2: Milestone 2's concrete deliverable (separate capture from transfer) is implemented through the canonical owners and proven.
- [x] AC3: Milestone 3's concrete deliverable (preserve actual failure evidence) is implemented through the canonical owners and proven.
- [x] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [x] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [x] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Process/container lost after earlier revision saved | Keep earlier source available; reconcile any uploaded manifest; expose unsaved coverage rather than restart/overwrite. |
| New edit during transfer | Finish old immutable save, leave dirty and schedule next; never advertise full latest coverage. |
| R2 succeeded then SQL failed | Inspect same attempt and publish once if still eligible; no orphan mistaken for canonical source. |
| Cleanup fails after publication | Saved status stays true with separate cleanup evidence; no duplicate save to compensate. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Compose one attempt

**Deliverable and implementation:** Add narrow capture/store/ledger dependencies and an explicit result union for saved/no-change/pending/failed/unknown. Authorize through trusted internal Project identity and active lifecycle. Make one inspect/reconcile path usable after eviction.

### Milestone 2 — Separate capture from transfer

**Deliverable and implementation:** Open the captured streams using generation-bound capabilities after source admission releases. Keep backpressure and bounds; do not keep request-scoped DB connections across scheduling waits. Persist enough receipt identity to inspect R2/SQL after response loss without a generic saga framework.

### Milestone 3 — Preserve actual failure evidence

**Deliverable and implementation:** Map phases capture/upload/manifest/publication/cleanup through existing errors. Distinguish no local capture, remote upload completed and business publication completed. Emit one terminal failure plus native origin as appropriate, with operation/Project/revision correlation and redacted useful cause.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

```runner-validation
{"checks":["complete"]}
```

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/development-source/save-service.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-save-service.integration.test.ts
```

Use narrow owned runtime/store fault ports with real ledger integration. Assert a concurrent edit can complete while the upload is held, and both causal error and save state survive failures.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`476-background-source-save-service`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

### Local coding candidate, 2026-10-17

Branch `main`, base `7cfffed6`, upstream `origin/main`; checkout was clean at admission and 474/475 were committed predecessors. No unrelated files or processes were found. The private maintenance operation takes a validated Project, initiating user and attempt identity; each ledger transition rechecks membership in a fresh short SQL scope. The capture lane uses a single absolute native deadline and no foreground mutation admission. The existing staged receipt is inspected on retry; only exact stage and receipt absence after the native lock settles permits capture under the same claim. A staged manifest is recorded before sequential R2 transfer. Publication alone advances the saved head, and settled stage cleanup is secondary. No public autosave schedule, status or checkpoint change is claimed.

AC1–AC3 local proof: `save-service.test.ts` 8/8 passed for held upload, exact generation, no-change, stage reuse/absence, uploaded-manifest reconciliation, SQL response ambiguity, distinct manifest phase with original provider cause, and cleanup failure. `source-save-service.integration.test.ts` 1/1 passed on real PostgreSQL for closed SQL scopes during held upload, ready/head publication, no-change, committed claim recovery after absent native stage and membership revocation before publication. The first rebuilt native image `sha256:a68e34811594f26ce84d2d39d377f6794191e9d9eca3c548723bec517a00b55f` passed the complete focused file 15/15 with 31 owned creations and zero residue. The corrected final image `sha256:2d63db313c2c272348a74b4a6c0b10e16216f4e660a4440287deb7e1a4cc2106` passed the changed receipt case 1/1 (14 intentionally unselected) with 3 owned creations and zero residue; the case rejects a partial stage. AC4’s parent ledger names these cases; integrated hosted proof belongs to 490 and remains unrun. AC5’s focused platform/runtime-tooling TypeScript checks passed; existing DirectoryBackup assertions remain active. AC6’s runner-owned complete local gate passed on the candidate below.

Design review: PostgreSQL remains the sole saved-head authority and ProjectSandbox the sole physical generation owner. The new service receives narrow ledger, store and capture ports and retains no Database handle. A lost R2/SQL response is inspected by the same attempt ID, and an old attempt cannot bypass ledger epoch/sequence or membership guards. Native receipt absence is classified only after the process lock and generation check; all other observation failures remain errors. Source bytes stay within the predecessor quota, while the Worker performs one sequential transfer. No obsolete production caller is removed in this child; the active checkpoint path remains until its assigned cutover. Documentation changed only the internal unselected capability description. No cloud operation, deployment or shared resource mutation occurred.

Focused commands on the coding candidate: `corepack pnpm --filter @vibeeasy/platform test:unit src/development-source/save-service.test.ts` (8/8), `corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-save-service.integration.test.ts` (1/1, real PostgreSQL through local rootless Docker), and `nsenter --target <rootlesskit-child-pid> --user --net -- corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/source-capture.runtime.test.ts` (15/15 on first image), followed by that selector with `-t 'distinguishes an absent attempt receipt'` (1/1 on the corrected final image). Local image fixtures reported zero owned residue after each settled run. Platform `tsc --noEmit`, runtime-tooling `tsc`, `check:architecture`, focused Biome, `docs:check` and `python3 scripts/runner_queue.py --check` passed. CI currently has only `workflow_dispatch`; no automatic CI or hosted provider result is claimed.

Runner complete gate on candidate digest `c5f2cefc760e6cab255fa290755df213ad0b5b64f9ebf54fce0ce2aea541cfa6`: `corepack pnpm check` passed with exit 0. The runner's `validation-1-complete-terminal.json` reports matching input/start/end digests, status `passed`, 40 cases and zero failures; `validation-1-complete-report.json` records 40 attempted tasks, 35 executed successfully and 5 local cache hits. This is local proof only; integrated hosted acceptance remains assigned to 490. Closeout changed only this task's completion metadata and the queue manifest/generated view, leaving validated source and documentation inputs unchanged. Owned temporary native fixtures had zero residue; shared local development services were preserved.

