# Task 312 — Recover manual checkpoint after idle retirement

**Status:** Complete — deterministic/native gates, development publication, unchanged focused App regression and full Task 285 aggregate passed.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Successor:** Rerun Task 285 before Task 303.

## Scope and task-size gate

One outcome: a public manual checkpoint transparently recovers a legitimately
retired physical workspace from its exact current durable source/database pair.
Reuse the existing checkpoint, hydration, coordination and snapshot boundaries.
Do not expand optional database acceptance into general lifecycle redesign.

## Observed failure

Task 285 focused fresh App regression `e2e-606f3383a2eb` created Project
`prj_01m4bkm6vzfz3b8h5bs3chcgx9`. `workspace.ensure` succeeded, then the immediate
manual checkpoint failed with `workspace.unavailable`.

Structured operation `00da76fe-142e-4b0a-b293-ae5dd902f738`, error
`fc51ef6b-7a5a-4603-8f22-5b6ab2ae663b`, proves the cause was
`checkpoint_source_not_prepared` in `WorkspaceManager.prepareLocalCheckpoint`.
Provider telemetry records successful idle retirement at
`2026-10-07T16:39:45.744Z`, followed by owned cleanup at
`2026-10-07T16:39:54.485Z`. The run's owned cleanup passed. A snapshot existed
during cleanup; inspect paired checkpoint truth in the regression rather than
assuming a snapshot alone proves finalized source ownership.

Evidence: `/private/tmp/vibeeasy-285-app-reproduction-2.log`,
`/private/tmp/vibeeasy-285-checkpoint-telemetry-exception.log`, and
`/private/tmp/vibeeasy-285-retirement-telemetry.log`.
Earlier network interruption and transient preflight failure remain distinct.

## Authoritative path

`HeadlessIdeService.checkpoint` → `AdmittedIdeOperations.checkpoint` →
`DevelopmentCheckpointService.checkpoint` →
`CloudflareWorkspaceRuntime.prepareLocalCheckpoint` →
`WorkspaceManager.prepareLocalCheckpoint`.

Current preparation rejects absent prepared markers before the existing
`WorkspaceManager.prepare` recovery path. Reuse exact hydration and paired D1
restoration under the same authoritative Project lease. PostgreSQL current
checkpoint metadata and immutable DirectoryBackup/R2 artifacts remain truth.

## Implementation constraints

- Read current source/pair after admission; never consume stale pre-queue state.
- Recovery must distinguish absent disposable compute from incompatible or
  incoherent prepared state and fail closed for corrupt/missing saved artifacts.
- Preserve warm uncheckpointed source and local D1; no unconditional rehydrate,
  template fallback after checkpoint history, or overwrite of an existing checkout.
- Preserve writer quiescence, generation fencing, source verification and atomic
  source + nullable snapshot finalization.
- Keep inspection-first semantics for unknown preparation/capture/export effects.
- No extra caller `ensure`, correctness sleeps, retries, timeout increases or
  removal of the App regression's immediate checkpoint assertion.
- Investigate long ensure/admission versus queued idle retirement. Do not claim
  that race's detailed ordering beyond the recorded telemetry without proof.

## Validation and acceptance

- [x] Focused real native source-only and DB-backed checkpoint after verified
  physical retirement recovers the exact pair without a caller ensure.
- [x] Warm dirty source/local DB survives normal manual capture unchanged until saved.
- [x] Missing/corrupt checkpoint, incompatible state and unknown effects fail closed.
- [x] Idle/foreground concurrency remains under the single Project lease.
- [x] Deterministic checks pass without provider-dependent ordinary tests.
- [x] Publish matching development code only; no database reset or production change.
- [x] Task 285 focused fresh App regression passes unchanged after owned cleanup.
- [x] Full Task 285 lifecycle and App aggregate passes with verified owned cleanup.

## Stop condition

Close this narrow recovery fix, then rerun/close Task 285. Do not start Task 303
or implement starter-family work in this task.

## Implementation and evidence

User explicitly authorized implementing this prerequisite and finishing Task 285.
The application service passes a lazy current-source recovery capability to
checkpoint preparation. It is invoked only for an absent preparation marker and absent Project checkout,
under the same already-admitted Project lease. An existing checkout with a
missing marker cannot select recovery or reset potentially unsaved local D1. The existing exact hydration,
SQL restoration, dependency/migration preparation and source capture paths run
before finalizing a new pair. Warm/staged-intent behavior does not reselect source.
No timeout, maintenance policy, retry, provider API or dependency was changed.

Focused local proof:

- Workspace tests: 39 passed, including cold pair selection and warm/incompatible/
  corrupt markers preventing recovery.
- Real PostgreSQL checkpoint integration: 67 passed, including source-only and
  DB-backed current pair selection, incomplete-history rejection and the existing
  lost-response/staged-intent/finalization concurrency cases.
- Runtime hydration adapter integration: 21 passed.
- Native physical replacement: 2 selected tests passed, 1 unrelated test unselected;
  source-only and D1 pairs survive physical destruction, unsaved source/rows do
  not, no caller ensure, 7 owned container creations with zero residue.
  `/private/tmp/vibeeasy-312-native-final-2.log` records the final 176.93s aggregate; each
  case retains its 180s test/operation bound.
- Final `corepack pnpm check`: all 27 tasks / 1,731 tests passed in 1m39.122s;
  Platform/tooling typecheck, Biome, documentation and architecture checks passed.
  Evidence: `/private/tmp/vibeeasy-312-check-final-2.log`.

Preserved first failures: the new native fixture initially passed an unknown-length
SQL stream directly to R2; it now reuses `R2DevelopmentDbSnapshotStore` for bounded,
checksum-checked fixed-length transfer. The first full gate found the existing
adapter assertion expected five arguments; it now requires the sixth recovery
capability without removing authorization/source assertions. Focused corrected
tests passed. Permission review timed out before the first integration command
started; its permitted one retry started and passed.

Current official [DirectoryBackup documentation](https://developers.cloudflare.com/sandbox/reference/directory-backups/)
and installed stable Sandbox 1.0.0 types were checked. SDK restore verifies
archive integrity; VibeEasy retains the stronger absent-root, exact-Git,
quiescence and paired-state checks. The stable skill's old 0.x command examples
were not copied into this already-migrated 1.0 runtime.

Development publication completed with the existing `--platform-only` rollout:
Platform `a77db7dd-0bd9-4fd7-9a8e-58c648599dd0`, Dispatch
`af6dd69f-268f-4868-b035-c425d6dfef97`, Preview
`fe3313fc-c80e-490f-b78e-b30b6917103a`. No database migration/reset or production
publication occurred in this fix. `/private/tmp/vibeeasy-312-deploy.log` retains
publication evidence.

The unchanged focused App regression passed on development:
`e2e-1d2c9dc1204d`, Project `prj_01m4bq5hazfnx9f7807846kaq7`, deployment
`dep_01m4bqb289f5tv7m5eypzf33q8`. It verified manual checkpoint, exact ready
source/database pair, lazy production D1, candidate binding and browser Notes
creation/persistence after reload. Its owned cleanup passed; one selected test
passed, the optional lifecycle was unselected. Evidence:
`/private/tmp/vibeeasy-312-app-cloud.log` (299.30s aggregate).

Final full Task 285 aggregate passed both unchanged hosted tests; exact owned
cleanup verified for both. Evidence: `/private/tmp/vibeeasy-285-cloud-final-3.log`
(745.31s (transform 230ms, setup 0ms, import 747ms, tests 744.48s, environment 0ms)). The optional lifecycle exercised both physical replacements and
five releases; the App regression again passed immediate manual checkpoint, Live
Notes and reload persistence. Earlier connection interruptions remain in Task 285
and did not change assertions, clocks or product retry semantics. Task 312 and
Task 285 are closed; Task 303 is next and was not started.
