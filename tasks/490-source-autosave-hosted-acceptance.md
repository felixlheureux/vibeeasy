# Task 490 — Accept durable source autosave and exact-source releases

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
**Priority:** P0
**Depends on:** [489](489-source-autosave-clean-development-cutover.md)
**Open questions:** none

## Goal

Accept that completed autosaves survive ephemeral compute loss, checkpoints deploy their exact saved source, and pending/failure states are visible without the old source+D1/container-state coupling.

All source and 494–503 implementation completion ledgers, 491's complete feature/docs removal, 492's clean resource reset and 489's coherent development cutover are prerequisites. Preserve 448/470 diagnostic evidence and explicit supported-host deferrals. This task does not satisfy or erase 434's remaining native browser/local-auth/image-host acceptance.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

Expected changes: final acceptance ledger, small existing test fixtures/selectors and task/queue status. May change focused acceptance helper code needed to observe the real boundary. Do not implement broad fixes, resize completed tasks, weaken existing gates, introduce hidden diagnostic endpoints or retain obsolete snapshot/source-pair code or documentation.

Open choices: compatible cases may share an owned fixture; choose concise evidence layout and supported current selectors. Product invariants and required failure families are fixed.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 acceptance. **Recorded admission:** Planned. **Parent:** [471](471-background-source-autosave-plan.md).
**After:** complete interleaved 493/471 implementation, resource reset 492 and rollout 489. **Next:** [504](504-workspace-reliability-hosted-acceptance.md), then 517/518/523/524/525 → 324–337 → 434 → 339–345.
**Type:** Integrated audit/acceptance; no broad implementation or production rollout.

### Required context

490 certifies source durability and exact-source release; 504 certifies recovery and continued development after command/runtime failures. Reuse exact matching candidate observations with per-case evidence links; neither acceptance is a blanket substitute for the other. Do not start 324 before both and final backend acceptance 525 close.

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read AGENTS.md, TEMPLATE.md, parent 471, all 472–489 and 491–492 completion ledgers, docs/{README,architecture,agent-interface,testing,debugging,configuration,local-development,resource-naming}.md. For compiled dashboard proof also read apps/control-panel/AGENTS.md and docs/control-panel-frontend.md. Re-read actual implementation and serving candidate; do not test against task prose alone.

### Current implementation / starting map

The parent inventory names the baseline owners. The final candidate must have:

- One internal manifest/inclusion policy, native capture/materialization capability and R2 adapter.
- One PostgreSQL source revision/attempt/reference ledger and fenced latest pointer.
- ProjectSandbox-owned alarm driving runtime/save/idle work without cold wakes; obsolete coordination/maintenance resources absent.
- All real source mutation/background writer hooks feeding durable pending state.
- Source-only checkpoint pin and deployment-scoped source/migration provenance.
- Disposable local development DB initialization, separate production D1 applicability.
- Shared REST/MCP/Project source-save state, existing dashboard views and saved-revision ZIP.
- Safe lifecycle/retention ownership and removal of the superseded backup/continuity graph.

Existing proof owners include apps/platform/tests/{integration,runtime/native}, tests/cloud/{source-integrity,workspace-cold-ensure,workspace-git-recovery,app-checkpoint-recovery,development-db-recovery,production-release,optional-database,checkpoint-download}.cloud.test.ts and dashboard Working/download runners. Reuse or rename these with assertion mapping; do not add a second complete suite that duplicates every old journey.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One cross-flow verdict, two acceptance milestones. Broad coverage belongs here because this is acceptance, not permission to implement multiple defects in one task. A failed invariant receives a concrete narrow task before acceptance resumes. No prototype campaign, mass fault injection, provider migration or timeout expansion.

A/B: trace real mutation → durable schedule → native capture → R2 bytes/manifest → PostgreSQL publication → recovery/pin/build/download through the actual registered service and native entrypoints. Reuse child fixtures, native admission, real PostgreSQL, cloud preflight, exact resource receipts and established diagnostic tooling.

C: distinguish local mutation success, source publication, checkpoint pin, Workflow handoff, build and production activation. Use exact attempt/revision/generation identity for duplicates, races and lost responses. Logs/elapsed time are not durability receipts.

D: use synthetic files/Projects and owned development compute. Customer incidents motivate the tests but are not replay targets. Never deliberately kill customer workloads, expose credentials or delete unrelated source/production data.

E/F: record documented guarantees, pinned runtime/library behavior and actual hosted observations separately. Existing policy owns clocks, source limits and retry schedules. A 15-second target is not a guaranteed maximum loss window.

G: real bytes recovered from R2 after actual physical compute loss prove durability. A status field, upload spy, identical in-memory fixture or surviving container does not. Native and UI diagnostics must retain original causes; an emitted event is not retrieved Sentry/Cloudflare evidence.

### Locked decisions / acceptance limits

- Stay on Cloudflare and use R2 immutable files plus complete manifests; no mounted object filesystem or container/process snapshot.
- Saved means publication completed, not merely that local writes or a PUT returned. Files newer than the completed save may still be lost; communicate this explicitly.
- Save failure never makes the last complete revision disappear. Corrupt/missing durable data is an error, not permission to use an old checkpoint/template.
- No source save requires a successful test/build, development SQL export, manual checkpoint, local application stop or Git commit.
- Production D1/migrations are driven by pinned source applicability, not dev snapshot presence.
- No runtime legacy fallback/dual-write path or old-data migration is required. Development data/resources may be wiped without migration; 491 removes the feature and obsolete docs, 492 resets resources, and 489 initializes the replacement.
- Dashboard observation never wakes compute or publishes; hosted preview is removed by 505 and human review uses confirmed Live. MCP browser tools remain retired.
- Preserve first cause/phase/correlation and unknown-effect inspection from 450–470. Neither generic wrappers nor lower logging counts prove reliability.

### Research and cost interpretation

Use 471's official R2 consistency/Workers API, DO alarms/lifetime, Node/Git and immutable-backup ordering sources. Recheck only changed pinned mechanisms, not a new architecture survey. Cloudflare billing is usage-based; current Standard R2 pricing is a reference, not a quote for the whole platform. Include scans/Worker/DO/container work and retained bytes, not just object PUTs. Free allocations are account-wide. No performance result or zero-loss guarantee can be inferred from these docs.

## Behavior and acceptance

- [ ] AC1: Every actual source writer/reader/lifecycle/cleanup flow has a current owner and proof, without undocumented old-format fallback.
- [ ] AC2: Completed autosave survives actual physical compute loss during a later running command without checkpoint; pending unsaved loss is accurately reported.
- [ ] AC3: Exact pinned source builds after interactive compute removal; production DB/migration behavior is independent of disposable development snapshots.
- [ ] AC4: Manifest/R2/SQL integrity, duplicate/stale writer/unknown-response handling, bounded scheduling and safe retention pass at their required real boundaries.
- [ ] AC5: Dashboard/MCP status and saved downloads are truthful, useful failures remain traceable, and hosted-preview removal and confirmed Live review are preserved.
- [ ] AC6: Cost/operation evidence shows changed-file uploads, no-op suppression and no cold/idle hot loop; no unmeasured guarantee is made.
- [ ] AC7: Fresh deterministic and required hosted gates certify the same deployed candidate; unrun/blocked/deferred evidence is labeled accurately.
- [ ] AC8: Obsolete snapshot code/schema/config/resources and legacy docs/task copies are removed; docs/queue/links and current proof are coherent, with any incomplete cleanup explicitly blocking acceptance.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / cleanup rules

Missing revision bytes: fail integrity and preserve evidence, never fall back. Unknown publication: inspect same attempt/head. Unknown arbitrary exec/migration: do not replay. Source save blocked: keep older revision and expose pending risk. Lifecycle/GC settlement unknown: keep ownership and do not delete dependent resources. Sink failure: use 450's surviving correlation path.

After two expensive failures with the same signature and no new evidence, stop repeating; diagnose the first failing boundary with a focused reproducer. Independent defects become narrow tasks. Never suppress events, clear Sentry issues, broaden catch wrappers or change status to success to close acceptance.

Cleanup exact owned synthetic Projects, browser sessions, streams, processes, capture areas, R2 objects and fixtures only after dependent work settles. Remove debug-only routes/instrumentation and inert canaries. Preserve redacted evidence; unrelated data and the only evidence of unresolved work remain untouched.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Reconcile final-source proof and candidate

**Deliverable:** complete flow/case ownership with a fresh deterministic gate on the exact candidate.

1. Enumerate actual write/edit/exec/upload/import/template/bootstrap/semantic/background mutation paths; check that before-effect pending admission and after-effect notification plus active reconciliation cover each. Classify pure observation and local DB-only activity separately.
2. Trace all paths that select saved source, declare readiness, pin checkpoints, build/read migrations, export files, retire/replace/destroy compute or delete stored bytes. Locate each atomic guard and error owner. Search alone is not proof; inspect call graphs and schema constraints.
3. Reconcile each child's cases, removed assertions and original diagnostic fidelity. Explicitly replace Git-history-survival and dev-DB-snapshot-survival assertions; retain production SQL data/migrations, Project isolation, exact edits and unknown-command semantics.
4. Ensure newly added tests are actually discovered by their intended runner and complete gate. Run focused corrections, affected typechecks/architecture/docs checks, then a fresh complete deterministic gate on the final candidate. Record the real CI triggers; do not equate manual workflow_dispatch with automatic CI.
5. Record actual package versions, schema baseline, Worker/native image identities, generated/deployed configuration and cloud preflight. Candidate skew blocks acceptance.

**Validation:** all required local failure rows below must have actual results, including real concurrent PostgreSQL and native helper/execution cases. Do not substitute mocked providers for those tiers.

### Milestone 2 — Prove durability and exact-source behavior in development

Before paid execution record question, why narrower proof is insufficient, development target, candidate, synthetic Project/resources and cleanup. Reuse the existing real-cloud wrapper/fixtures and approved environment. No user/customer resource destruction.

| Case | Required action | Required observation / proof boundary |
| --- | --- | --- |
| 490-A first save | Create synthetic Project; ensure normally; edit tracked source, add new binary asset/empty file, rename/delete file and change executable mode without checkpoint | Exact manifest and bytes become durably published; Git index remains untouched; source policy includes required hidden/config/lock/migration files. Detailed path attacks are native/local proof, one hosted normal transfer is required |
| 490-B reported incident | Apply useful edit; start a held-open long test/build command; wait for observable save publication while command is still running; destroy the owned physical container | Prior completed edit is remotely saved before command ends and recovered in a newly proven generation without checkpoint; fake timers or process/DO restart alone cannot close this row |
| 490-C unsaved window | Publish R1; prevent next publication with a controlled owned failure; make a newer edit; observe failure/pending; lose compute | Recover verified R1 and report possible newer-work loss with cause/correlation. Never claim all work saved or permanently block known recoverable R1 |
| 490-D ordering/unknown | R2 PUT commits then response is lost; SQL publication commits then response is lost; duplicate alarm and stale generation publication | Same attempt reconciles; no regressed pointer, partial manifest, duplicate publication or clearing later dirty work. Actual R2 normal semantics plus Worker fault injection and real SQL concurrency prove distinct boundaries; do not pretend a mock was a hosted timeout |
| 490-E scheduler | Continuous edits, background file writer, failed/unknown command, DO eviction, no-op scans and terminal source-policy failure | Bounded coalescing/max-postponement policy, durable restart, concrete blocker/backoff and no retry storm. No scans wake cold compute; internal saves do not indefinitely extend human idle |
| 490-F recovery integrity | Restore current save in fresh generation; test missing/corrupt object and interrupted restore at the actual materializer | Complete bytes/modes/path set, no stale/template fallback, no live-source overwrite on uncertain observation. Dependency/install or local DB failure remains distinct from durable-source availability |
| 490-G source pin and release | Checkpoint R1, then edit/save R2; remove interactive compute; build/retry pinned release | Published artifact/migration provenance references R1 only; no latest read, interactive workspace or .git dependency; current production stays unchanged on build/migration failure |
| 490-H databases | Default App/Accounts source uses D1, with no dev snapshot; retain production test row across another release; test database-free source | Production provisioning/binding/migrations/health run when required and skip correctly when absent. Warm dev row survives normal ensure; fresh dev generation initializes migrations and truthfully reports disposable data reset. No local SQL copied into production |
| 490-I downloads | Download latest autosave without any checkpoint from a cold Project; race newer save and cancel a failed stream | Exact selected ZIP bytes, bounded stream, no ensure/compute/app start, no mixed revision/partial success; Project/account isolation and cause correlation retained |
| 490-J dashboard/agent | Observe pending→saved, retained-save+failure, unknown, cold+saved, dev-data-reset and account switch through actual contracts/UI | Useful inline state and cause/reference, no stale account output, no false ensure prerequisite, no misleading INVALID_ARGUMENT. Hosted preview remains absent; human review uses confirmed Live and optional native Chromium remains the agent verification path |
| 490-K lifecycle | Race edit with idle flush/destroy; request replacement during pending save; restart/resume the runtime scheduler | Source settles before voluntary discard/replacement; later activity prevents retirement; no automatic deployment or dev DB capture; unknown cleanup remains inspect-first |
| 490-L retention | Prune older autosaves while retained checkpoint/build/download references exist; race upload/reader admission and cleanup | Referenced files survive, only unreachable owned bytes removed, bounded paginated work and convergent delete receipts. Real SQL and Worker boundary proof required; one actual owned R2 cleanup validates provider path |
| 490-M diagnostics | Induce one source upload/retrieval failure and one publication/scheduler failure through actual owning boundaries | Public safe cause/phase and request/operation references correlate to retrieved protected records; original cause preserved, no customer contents/secrets. Maintenance terminal failure stays visible without repeating thousands of attempts |
| 490-O removal | Inspect active code/schema/config/generated images, current docs/task files and deployed development resources after 491/492/489 | No dev DB snapshot capability, table, binding, feature resource, obsolete guide, Project archive/reopen surface/state or dormant stub remains. Old development data need not survive; new source save/recovery/build/DB flows work from fresh fixtures. Remaining unrelated uses of the word snapshot (test tooling/Drizzle/production) are classified, not falsely removed |
| 490-N cost | Record one new file/change, unchanged save and bounded idle interval on the same candidate | Changed file bytes + manifest only; no repeated full archive, no per-file HEAD for all known unchanged files without rationale, no-op produces no blob/revision writes, cold workspace no recurring compute scan. Record retained bytes/R2 call counts/scan duration, not invented monthly savings |

Deterministic failure proofs may cover dangerous/unavailable fault mechanics where the table permits, but normal hosted capture/upload/publication/recovery/build/download and physical compute loss must actually run. Record test boundary honestly. Do not add destructive public fault controls just to claim a hosted case.

For each row retain:

~~~text
case / child cases / actual entry and assertion owner
candidate / Worker + native image + schema + compiled UI identity
Project and exact owned resources / physical generation before and after
attempt + source revision + checkpoint/deployment identity as applicable
observed pending/captured/published state and selected file hashes
actual command + UTC times + passed/failed/blocked
original cause/phase / public reference / protected Sentry or Cloudflare record
R2 calls/bytes and bounded counters where relevant
cleanup receipt / unknown settlement / safe next action
~~~

## Removal and documentation

### Documentation impact

Update active docs only for newly verified limits/commands/operations; implementations should already have updated architecture. Parent 471 and child/task evidence retain actual results. Update tasks/README.md next pointer to 504 only after this acceptance; 517/518/523/524/525 follow before 324; README follows that queue. Existing 434/470 host deferrals remain explicit and separate.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification commands and discovery

From repo root, begin with the documented prerequisite/profile for the selected environment:

~~~bash
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
corepack pnpm test:cloud tests/cloud/source-integrity.cloud.test.ts
corepack pnpm test:cloud tests/cloud/workspace-cold-ensure.cloud.test.ts
corepack pnpm test:cloud tests/cloud/production-release.cloud.test.ts
corepack pnpm test:cloud tests/cloud/checkpoint-download.cloud.test.ts
~~~

These are existing starting selectors, not a complete matrix by themselves. Add the new autosave scenario to the existing suite and run its exact discovered selector plus affected App/DB/preview journeys. If child tasks renamed a legacy test, record the new selector and its assertion mapping. Use the current complete cloud suite only when required to close cross-flow coverage; do not repeatedly rerun it as a debugger. No coverage, cold-repetition, isolation or timeout shortcut is authorized.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`490-source-autosave-hosted-acceptance`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Stop after the integrated verdict and exact cleanup, then continue at 324. Do not start performance optimization or mandatory agent-guidance work here.

Report **Implemented/accepted; Engineering evidence; Research; Tests; Failure/recovery evidence; Provider/cloud/AX; Docs impact; Deviations; Follow-ups; Debug residues**. Lead with whether the user incident is prevented for completed saves, the actual remaining unsaved window/limits, and any blocking case. No percentage-complete score substitutes for the matrix.

