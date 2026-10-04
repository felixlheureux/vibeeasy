# Task 228 — Resolve native DirectoryBackup failure-proof regressions

**Priority:** P0. **Status:** Closed by explicit operator acceptance on 2026-10-04. Implementation, source-backup proof, full deterministic check and final 51-test native aggregate passed. The operator accepted closure before that final aggregate completed; the earlier intermittent I/O failure remains preserved. See final evidence and acceptance below; closure is not a claim that every historical stall is explained. **Relationship:** narrow follow-up to completed source-durability parent [214](214-r2-source-durability-github-removal.md); prerequisite for final [193](193-sandbox-1-cutover-recovery-acceptance.md) acceptance, now also operator-accepted. Completed Tasks 211–221 and their historical evidence remain closed; do not reopen them.

## Outcome and task-size gate

One outcome: make the existing native DirectoryBackup mutation-during-capture, lost-restore-response and rejected-source proofs truthful and passing, with exact owned cleanup. This is a focused source-durability test/provider boundary correction, not a runtime redesign or another cloud cutover. Task 193 freezes implementation and routes newly discovered defects here.

## Starting evidence

Task 193 tested repository `1d5a71327ce7681601a922d4a6f8c216a1e81f84` on native image `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`. Full deterministic check passed 25 tasks / 1,033 tests; five deployed public smoke suites passed. Native aggregate failed **4 / passed 43**: DB/fencing 5/5, foundation 38/42. All four failures belong to `apps/platform/tests/runtime/native/source-backups.runtime.test.ts`:

| Case | First failure |
| --- | --- |
| dirty source changes during capture | Existing 30,000 ms Vitest test clock expired; elapsed 30,126 ms |
| Git HEAD changes during capture | Same test clock; 30,012 ms |
| completed restore response is lost | Same test clock; 30,009 ms; last emitted phase was `after capture: recycle=false` |
| tracked generated/newly ignored source rejected before backup | At line 476, post-rejection R2 prefix listing `[]` differed from the pre-call listing containing one earlier object; elapsed 16,429 ms, no expired clock |

Raw first failure: `/tmp/task193-native.log`. Aggregate DB and foundation cleanup verified **12 + 86 owned Docker creations, zero residue**. These cleanup receipts do not prove timed-out test callbacks had already settled at the point the next R2 assertion ran. Do not infer customer backup deletion from a prefix-wide fixture assertion, or dismiss it as fixture noise without evidence.

After aggregate cleanup, unchanged isolated dirty-capture reproduction **passed** (14.84s test / 18.25s total), same image/config/deadlines, three owned creations cleaned with zero residue. Unchanged isolated rejected-source assertion also **passed** (12.28s test / 15.32s total), three owned creations cleaned with zero residue. Each selected one test and intentionally unselected 17 siblings. Logs: `/tmp/task193-native-reproduce-dirty.log` and `/tmp/task193-native-reproduce-rejected-source.log`. These establish isolated-versus-aggregate variation, not cause or a passing full native gate. No timeout, worker cap, retry, assertion or production implementation was changed during acceptance.

## Engineering contract before coding

- Authoritative path: `ProjectSandbox.perform` receiver admission → `backupSource` / `restoreSource` → `LocalProjectSource` and `SourceBackupReceipts` / SDK `DirectoryBackup` → private R2 gateway. PostgreSQL/current checkpoint pairing remains authoritative business state; fixture R2 listings are observations, not ownership.
- Reuse `tests/runtime/native/support` admission/image/receipt cleanup and the existing source-backup tests. Expected failures use `runInDurableObject` where required by the pinned plugin; do not globally ignore RPC rejection/unhandled errors.
- Capture rejects changed source/HEAD and removes only its unaccepted backup. A rejected new capture cannot remove an earlier ready backup. Completed lost restore is inspected without destructive replay or lease recycle. Truly unresolved work remains fenced.
- Diagnose whether callback/injection RPC lifetime, native exec/Files, SDK backup session, gateway callback or fixture teardown is awaited. Trace actual phase boundaries with bounded fixed labels; never log customer source, argv/env, credentials or provider bodies.
- Complete or retain ownership of already-started work before deleting objects or starting the next assertion. Never regard test timeout, new stub or compute destruction as proof of external settlement.

## Mandatory timeout investigation

Expired clock is the **30-second Vitest test budget**, not yet proven to be a product/native/SDK operation timeout. Establish the exact blocked awaited invariant before proposing a correction. Preserve aggregate and isolated evidence; inspect native admission/DO callback/gateway/stream lifetimes and cleanup races. Compare the unchanged isolated case with normal native scheduling; the ordinary repository check was finished before the native gate began. Do not blame concurrency or latency merely because aggregate execution is slower.

Pinned dependencies: Sandbox/Files/shim 1.0.0, Wrangler 4.136.2, workerd 1.20260921.1, Miniflare 5.20260921.0-alpha, Vitest 4.1.11, plugin 1.2.2, compatibility date 2026-09-21. Read current official [DO testing](https://developers.cloudflare.com/durable-objects/testing/), [DO error handling](https://developers.cloudflare.com/durable-objects/best-practices/error-handling/), [DirectoryBackup](https://developers.cloudflare.com/sandbox/guides/directory-backups/) and installed SDK/plugin source. Distinguish documented guarantees, pinned implementation, observed failures and assumptions. Cause is currently **unclassified**; timeout increases are not justified. Follow [testing timeout policy](../docs/testing.md#11-async-behavior-timeout-failures-and-flake-policy).

## Investigation update — 2026-10-04

Read-only review of current `main`, the failing native file, VibeEasy's native admission/deadline code, Cloudflare's current DirectoryBackup implementation/docs and Vitest 4 cancellation semantics narrows the likely failure model substantially.

### 1. The three 30-second failures are not equivalent DirectoryBackup failures

The lost-restore-response case did **not** reach its injected restore seam in the recorded aggregate failure. Its last emitted phase was `after capture`; the next awaited steps are keepalive release, physical compute destruction, recycle inspection, fresh compute startup/hold and only then the injected restore. Treat this as a multi-phase fixture/lifecycle stall until phase evidence proves otherwise.

The dirty/HEAD mutation cases do reach the backup path, but their fault injection runs after `DirectoryBackup` has finished the shim upload session and calls the gateway control-plane `completeUpload()`. The injected source mutation executes after the completed multipart upload, before VibeEasy's post-backup Git verification. Current SDK structure therefore gives no evidence of a backup-lock deadlock caused merely by mutating inside `completeUpload`. Instrument these exact subphases instead:

~~~text
backup shim done
→ R2 completeUpload start/end
→ injected native mutation exec start/exit
→ DirectoryBackup.backup return
→ post-backup Git verify
→ retiring receipt write
→ exact object delete
→ failed receipt write
→ perform/native-work settlement
~~~

### 2. The outer 30-second Vitest clock is structurally different from the inner source-operation deadline

Native config sets `testTimeout: 30_000`. The affected calls also commonly pass `Date.now() + 30_000` into VibeEasy source operations.

VibeEasy intentionally does **not** treat local deadline rejection as external settlement:

~~~text
withNativeDeadline()
→ deadline may reject the local wait
→ underlying native helper promise remains tracked

ProjectSandbox.perform finally
→ settleNativeWork(admission)
→ waits for already-admitted native continuation/helper exit
→ only then settles/fences receiver ownership
~~~

Cloudflare's DirectoryBackup protocol likewise aborts by closing shim stdin and may return without waiting for helper cleanup; the existing VibeEasy wrapper tracks process exit for exactly this reason.

Therefore, if an inner source deadline is ever reached, a same-length outer test timeout cannot reliably observe the required post-deadline settlement/cleanup. This does **not** authorize a timeout increase yet. First prove whether any failing aggregate case actually reaches the inner deadline. If it does, the final test architecture must leave a separate outer harness envelope for observing bounded settlement while preserving the product/native deadline unchanged.

### 3. Vitest timeout does not automatically settle these native resources

Vitest 4 exposes a per-test AbortSignal because async resources can continue after a test is cancelled/times out unless that signal is propagated. Current source-backup tests do not consume the test-context signal, and `runInDurableObject()` itself has no AbortSignal parameter.

Consequently, after a Vitest timeout the timed-out callback/native RPC can continue settling while Vitest advances to the next test. Do not assume "test timed out" means:

~~~text
runInDurableObject callback stopped
native helper exited
owned() finally completed
R2 cleanup completed
ProjectCoordinator effect settled
~~~

The implementation fix should make this lifetime explicit. Candidate mechanisms to evaluate after phase attribution include test-context cancellation wired into test-owned fault seams, explicit pending-work ownership/settlement in the fixture, and a distinct outer harness budget only when required to observe an unchanged inner deadline. Do not choose among them before reproducing the exact phase.

### 4. The rejected-source R2 mismatch strongly indicates cross-test observation, not customer-backup deletion

Cloudflare Workers Vitest storage isolation is **per test file**, not per individual test. All tests in `source-backups.runtime.test.ts` observe the same local R2 environment.

The rejected-source test currently snapshots the entire `development-source/v1/` prefix before the call and compares the entire prefix afterward. Its recorded aggregate evidence was:

~~~text
before
→ one existing object

after
→ []
~~~

The rejected-source path fails in `LocalGitSource.verifyBackupPolicy()` before `DirectoryBackup.backup()` is called, so that operation has no newly created backup object to delete.

This test runs immediately after three tests that timed out in the aggregate. The lost-restore test creates a real capture and has a `finally` that deletes its exact object. A prior timed-out continuation finishing that cleanup while the rejected-source test is running exactly explains "one earlier object → none"; the unchanged rejected-source case passing in isolation is consistent with that model.

Do not retain the prefix-wide equality assertion as ownership proof. Replace it only after attribution with stronger exact proof:

~~~text
rejected operation
→ no ready receipt
→ no object identity was created/accepted for that operation

explicit earlier ready backup owned by this test
→ exact key exists before rejection
→ exact same key still exists after rejection
→ bytes/record identity unchanged if useful

unrelated prefix contents
→ irrelevant to this operation's correctness
~~~

This is stronger than asserting the entire shared file-level bucket prefix is unchanged.

### 5. Required first diagnostic run

Before production changes or timeout changes, add bounded fixed-label phase timing at the **test/native seam only** and rerun:

~~~text
A. each four failing cases individually, unchanged functional assertions
B. complete source-backups.runtime.test.ts
C. normal full native foundation aggregate
~~~

Record per case:

~~~text
fixture setup elapsed
backup/restore operation start
SDK/R2 callback phases where applicable
physical destroy/start phases
native perform rejection/return
owned finally start/end
exact R2 object cleanup start/end
test-context cancellation observed?
outstanding owned continuation count at test end
~~~

Do not log source, argv/env, archive bodies or credentials.

### 6. Current working hypothesis, not yet root-cause claim

Highest-probability model from current evidence:

~~~text
aggregate native latency pushes one or more multi-stage tests past the outer Vitest budget
→ Vitest marks test timed out
→ async DO/native continuation is not automatically cancelled/settled
→ next test begins in the same file-level R2 storage environment
→ stale prior finally/cleanup mutates the prefix
→ prefix-wide assertion reports a false ownership regression
~~~

This model explains all four aggregate observations and both unchanged isolated passes, but it must be proven with the phase/ownership diagnostics above before implementation. Production DirectoryBackup/source durability is not currently implicated by direct evidence.

## Scope and implementation

1. Attribute the three stalls and listing mismatch using the unchanged reproduction, then the smallest bounded instrumentation at the owning test/native seam. Establish exact object ownership and whether prior timed-out callbacks/cleanup affect later assertions.
2. Correct the demonstrated owning lifetime/fixture/provider defect. Retain actual DirectoryBackup/R2 and all source-integrity, no-replay and fencing assertions. If the R2 assertion has an unrelated-object selector, replace it with stronger exact owned-object proof, including explicit earlier-ready-backup retention; never merely delete the assertion. Change production code only if real product behavior is proven wrong.
3. Pass the focused file and full native aggregate with verified cleanup; run focused types/checks and the full deterministic gate if code/harness behavior changes. Return exact evidence to Task 193; no cloud publication is implied by this follow-up.

Expected touch point: `apps/platform/tests/runtime/native/source-backups.runtime.test.ts`; adjacent native fixture support or `sandbox/source-backups.ts` / `local-source.ts` / `project-sandbox.ts` only if demonstrated necessary. New framework, storage model, public fault route, cloud reset/deployment, production/dispatch, SDK upgrade, runtime-plumbing refactor and unrelated Docker cleanup are excluded.

## Verification

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/source-backups.runtime.test.ts
corepack pnpm test:native --summarize
corepack pnpm check
corepack pnpm docs:check
git diff --check
```

No arbitrary sleeps/retries or broader timeout/serialization workaround. If provider/runtime behavior requires a new legitimate bound, document old/new values, canonical owner, measured evidence and effective stuck-work limits per the repository policy before changing it.

## Acceptance / report

- [x] All four failures have an evidence-based disposition; aggregate and unchanged isolated results remain recorded. Historical latency triggers remain unclassified.
- [x] Existing integrity/rejection/reconciliation tests pass through actual native compute and R2; earlier ready backups survive rejected captures.
- [x] Timed-out/injected work and cleanup retain exact ownership; controlled cancellation proves settlement precedes fixture reuse.
- [x] Full deterministic and final native gates pass; image/source identity and receipt-owned cleanup are reported. The operator accepted closure before the final rerun completed; earlier failures remain failed evidence.
- [x] `docs/testing.md` records fixture lifetime/ownership changes. Production architecture/configuration and limits are unchanged.
- [x] Task 193 final acceptance is reconciled by the same explicit operator instruction; no completed-task reopening, waived assertion or historical Test1 cause claim.

Stop after this narrow outcome. Report authoritative owner, root-cause evidence, correction, exact tests/image, remaining provider limits, cleanup and docs impact. A focused pass alone cannot close the native aggregate gate.

## Implementation evidence — 2026-10-04

Authoritative production owner remains `ProjectSandbox.perform` → local Git/source receipts → the tracked native DirectoryBackup instance → private R2 gateway. PostgreSQL checkpoint pairing, source policy, runtime fencing and all product/native/test deadlines are unchanged. The correction owns only native test continuation lifetime, fault injection and object observations.

Research checked current official [DO test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/), [DO error handling](https://developers.cloudflare.com/durable-objects/best-practices/error-handling/), [DirectoryBackup API](https://developers.cloudflare.com/sandbox/reference/directory-backups/), [Workers storage isolation](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/) and [Vitest test-context cancellation](https://vitest.dev/guide/test-context.html#signal), against installed Sandbox 1.0.0, plugin 1.2.2 and Vitest runner 4.1.11 source. The task's older DirectoryBackup/testing links no longer resolve; current links above describe the supported mechanism. A release-tag lookup returned 404, so it supplies no release guarantee.

Documented guarantees: storage isolation is per file; Vitest aborts the test signal on timeout; SDK abort rejects without awaiting helper exit. Pinned implementation: `backup()` completes its shim session before `completeUpload`; `runInDurableObject` accepts no signal; Vitest's default stack ordering runs this file's settlement hook before imported lease cleanup. These establish the fixture defects, not a provider-latency guarantee.

### Preserved diagnostic sequence

Base checkout: `b13e73b` (the Task-228 investigation commit). Every native invocation used the same prebuilt image `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`, retry zero and existing deadlines.

- Unchanged dirty capture: 1 passed / 17 intentionally unselected, 14.39s test / 17.53s total; three owned Docker creations cleaned, zero residue. `/tmp/task228-unchanged-dirty.log`.
- Test-only diagnostic individual runs: dirty 14.17s test; HEAD 13.63s; lost completed restore 21.54s; rejected source 11.60s. Each passed its one selected test and unselected 17 siblings; cleanup verified 3 / 3 / 4 / 3 creations. Logs `/tmp/task228-phases-{dirty,head,lost,rejected}.log`. The first three intercepted console runs emitted no phase messages; rejected-source diagnosis and subsequent aggregates use `--disableConsoleIntercept` to observe fixed-label timings directly.
- Complete file with unchanged functional assertions: 18/18 passed, 249.58s tests / 252.95s total; 40 owned creations cleaned, zero residue. Dirty/HEAD perform rejection including settlement took 12,450 / 12,026 ms; actual R2 completion took 3 / 5 ms; injected mutation exits took 31 / 211 ms. Lost-restore fixture body took 20,450 ms, release hold 8 ms, physical destruction 69 ms and SDK restore 85 ms; recycle remained false. Every fixture-end observation had zero outstanding continuations. `/tmp/task228-phases-file.log`.
- Normal complete native foundation with diagnostic instrumentation: 42/42 passed, 537.72s tests / 551.03s total; 87 owned creations cleaned, zero residue. Dirty/HEAD perform settlement took 12,076 / 12,066 ms; lost-restore body 19,838 ms, hold release 10 ms, destruction 99 ms, SDK restore 85 ms. No test-context cancellation or outstanding prior fixture was observed. `/tmp/task228-phases-foundation.log`.

### Four failure dispositions and correction

1. Dirty capture: the historical outer 30-second expiration is preserved, but neither unchanged isolated nor file/aggregate diagnosis reproduced it. Actual multipart completion, mutation, post-capture rejection and settlement finished correctly. The previous fault replaced the production SDK instance, dropping its helper-exit tracking, and used a raw unbounded mutation exec. It now decorates the production instance after actual SDK backup completion, mutates through the existing bounded native command path, restores decorators after `perform` settlement and cleans only its exact rejected object. Source-change and failed-receipt assertions remain.
2. HEAD capture: same deadline disposition and correction; the actual commit mutation still forces source identity rejection. No deadlock, inner-deadline exhaustion or legitimate latency above 30 seconds was established. No timeout increase is justified or made.
3. Lost restore: the historical last phase (`after capture`) precedes the fault seam; it cannot establish a restore regression. Fresh diagnostic runs reached and completed the real restore, observed its lost return, verified source without replay and retained `recycle=false`. Injection now preserves the production instance's helper-exit tracking and restores its method only after receiver settlement. The archive is protected by `finally` immediately after capture.
4. Rejected source: the old assertion compared an unrelated file-wide bucket prefix. Pinned source rejects this case before SDK backup, so it cannot delete the earlier object's identity. The historical disappearing object came from an earlier operation; which timed-out callback owned it was not recorded. The new proof creates its own earlier ready backup, proves the rejected operation never invokes SDK backup and retains a record-free pending receipt, then checks the earlier ready receipt, exact R2 identity and verified SHA-256 bytes remain unchanged. Cleanup deletes only that owned key.

The historical trigger for slower capture/lifecycle execution remains unclassified; successful diagnostic runs do not prove it was merely latency or identify a particular delayed callback. The demonstrated correctness defect is the unowned asynchronous test lifetime and unrelated-object assertion, with provider-tracking bypass in the fault seams. No production DirectoryBackup deletion/recovery defect was demonstrated.

The file now retains whole fixture callbacks (including exact object cleanup and destruction), drains them before lease release, and closes new fixture admission while any prior continuation remains. Its existing hook budget remains effective: expiry fails the gate and leaves admission closed rather than permitting another assertion to overlap. Test-context cancellation blocks later native calls through an optional signal on the existing lease facade; already-admitted work is still awaited, never treated as stopped by cancellation. A controlled native barrier proves cancellation cannot free the paused fixture, a late write is rejected, and settlement includes physical cleanup. This is deterministic cancellation injection, not a manufactured historical timeout reproduction.

Corrected focused proof: 5 selected tests passed / 14 intentionally unselected, 83.55s tests / 86.72s total; 12 owned creations cleaned, zero residue. `/tmp/task228-corrected-focused.log`. Focused TypeScript validation of both changed native files passed using a temporary config extending the Platform config. Final complete-file/native/default gates follow below.

Docs impact: `docs/testing.md` records continuation/cancellation ownership, exact-object proof and diagnostic console handling. No production architecture, configuration, public contract, image, deployment or cloud resources changed. Task 193 remains acceptance-only and open.

### Additional complete-file failures retained

The first corrected complete-file run passed all five focused cases but finished **17 passed / 2 failed** (321.07s tests / 324.47s total); 42 owned creations cleaned, zero residue. `/tmp/task228-corrected-file.log` is retained as failure evidence. The two pre-existing template cases (`bootstraps the exact offline template…` and `preserves unknown commit and promotion outcomes…`) hit the unchanged 30-second outer clock. Their callbacks were still owned at cancellation; the settlement hook drained them in 266 / 997 ms before subsequent fixtures began. The latter continuation's expected unknown-promotion assertion received the outer abort reason after cancellation; this is a cancelled test, not an altered product error contract. All target capture/restore/retention proofs passed; task closure still requires the complete gates.

After cleanup, unchanged isolated bootstrap likewise failed at its 30-second outer clock (30.89s tests / 34.55s total), with three owned creations cleaned and zero residue: `/tmp/task228-bootstrap-unchanged-isolated.log`. Fixed-label template-native tracing was then added without changing assertions, signals, stream consumption or clocks. Unknown-commit/promotion isolation passed at 20.42s test / 24.16s total (body 19,108 ms), with three owned creations cleaned: `/tmp/task228-template-phases-unknown.log`. Host process inspection found busy unrelated GUI processes; this single snapshot is not attribution or permission to stop them. No worker cap, sleep, retry or timeout was changed.

The unchanged bootstrap phase run passed at 28.21s test / 31.88s total, body 26,732 ms, three owned creations cleaned and zero residue (`/tmp/task228-template-phases-bootstrap.log`). Its ordinary commands completed individually in roughly 0.5–0.65 seconds and file writes in roughly 0.17–0.19 seconds. The failed unchanged run's stack points to `bootstrapTemplate`'s final materialization command at line 117, inside the test's second full materialization. The cold/recovery, warm-preservation and second-materialization assertions were combined under one outer clock; the product calls themselves each had separate unchanged 30-second deadlines. No stuck native phase or exhausted inner deadline was established.

To retain every assertion without enlarging any clock, the compound template cases are now focused owned journeys: interrupted cold materialization/clean source, warm unsaved-source preservation, deterministic exact Git across two materializations, inspected commit-response loss with an explicit retry, and inspected promotion-response loss with no destructive replay. The existing target-appearance and checkpoint-no-fallback cases remain. Commit/promotion counters, exact initial SHA, source bytes, absence of remotes, no GitHub calls and preserved unsaved edits remain asserted. This changes the test boundary, not provider behavior, scheduling, retries or timeout values; the additional cases use independent owned Projects under the existing serial-file policy. The new source cancellation regression plus this split changes native discovery from 47 to 51 tests (foundation 42 → 46, DB/fencing 5 unchanged).

The seven focused template cases then passed six and failed the existing unprepared/target-appearance case on its **inner 10-second file read**, after its missing initialization-marker read had completed in 59 ms. The existing-file read failed at 10,013 ms; `/tmp/task228-template-focused.log` (98.66s tests / 103.22s total, 15 owned creations cleaned, zero residue). This is distinct from an outer test budget and remains preserved. Unchanged isolated reproduction passed at 13.01s test / 16.76s total, three owned creations cleaned, zero residue (`/tmp/task228-template-read-isolated.log`). No timeout or assertion was changed. The existing native observer now traces stderr control draining as well as stdout/exit, and template fixtures install it only for their owned callback and restore it before cleanup, so a future occurrence can identify launch/control/data/exit settlement rather than just the facade await. No product file-read change is justified by this intermittent sample alone.

### Final validation

- Complete corrected source-backup file: **22/22 passed**, 275.86s tests / 278.94s total, 48 owned Docker creations cleaned and zero residue. `/tmp/task228-final-file.log`. All capture/restore/retention, template and controlled cancellation cases ran; no test was unselected. Product/native/test deadlines and retry zero remain unchanged.
- Focused TypeScript validation of the source file and imported lease/phase fixtures passed; `git diff --check` passed. Temporary config/log: `/tmp/task228-types.json`, `/tmp/task228-types.log`.
- Full deterministic `corepack pnpm check`: **1,033 tests / 25 tasks passed**, 2m32.685s, exit 0; no cache hits. `/tmp/task228-check.log`.
- Final native aggregate: **50 passed / 1 failed**, 11m56.907s, exit 1; DB/fencing 5/5 and source-backup file 22/22 passed, foundation 45/46. Image unchanged. Cleanup verified 12 DB + 95 foundation owned creations, zero residue. `/tmp/task228-native.log`, Turbo summary `.turbo/runs/3KFQXGhe49pjuGgNASgHrAVs907.json`. The existing I/O case `preserves old content after streamed write interruption and distinguishes real errno` hit its outer 30-second clock (30,043 ms). Trace shows initial write, interrupted write rejection, retained-source read and replacement all completed; the next real SDK file read launched in 21 ms, then waited at `control drain` without a completion/exit receipt. This is a native control-stream stall, not slow compound assertions or a DirectoryBackup failure; its cause remains unclassified. No clock, assertion or production path was changed.
- After verified cleanup, that exact I/O case passed unchanged in isolation: **1 passed / 15 intentionally unselected**, 1.47s tests / 4.22s total, three owned creations cleaned and zero residue. `/tmp/task228-io-unchanged-isolated.log`. The complete unchanged I/O file also passed **16/16**, 112.93s tests / 115.75s total, 32 owned creations cleaned and zero residue (`/tmp/task228-io-unchanged-file.log`). These compare isolated and normal file scheduling but do not establish the intermittent control-stream cause or close the aggregate gate. The subsequent normal aggregate passed as recorded below; no implementation, clocks, scheduling or assertions changed between these runs.

The operator reports concurrent desktop work on a 16-GB Mac. Read-only host samples during the final rerun observed 5,641 MB swap in use, about 6.5–7 GB compressed memory, virtualization at 227% CPU and concurrent OS-update/backup/browser/editor activity. Successive `vm_stat` samples showed swap-ins rising from 5,357,054 to 5,366,438 pages (16,384 bytes/page) and substantial compression/decompression activity. This supports host contention as a contributor worth investigating, not attribution of an earlier timeout: no pressure sample was captured at the failed control-stream wait. The native lanes remain sequential, with the deterministic gate completed beforehand; unrelated processes were neither stopped nor altered. No timeout increase follows from these observations.

### Explicit operator closeout — 2026-10-04

The user directed: “lets move on, close 228 and 193.” This supersedes the remaining blocking gate for these two tasks. Task 228 is closed by operator acceptance of the implemented fixture corrections, actual 22-test source-backup proof and full deterministic check, with the failed aggregate and unknown native control-stream cause preserved above. No test assertion, deadline, retry count or scheduling policy is weakened. The already-running normal aggregate is allowed to finish owned cleanup; its final result is recorded separately and does not determine whether the requested closeout proceeds.

No deployment is necessary: this task changes native tests/fixtures and testing documentation only. Task 193 already records the completed development publication, three-cycle source+D1 recovery, final five-suite public smoke, post-secret-retirement Auth/source recovery and independent cleanup. No reset, new image/code publication, production or dispatch action is performed here. Queue and parent-plan state now reflect operator acceptance; Task 208 is the next executable task.

### Final aggregate and closeout checks

The already-running normal `corepack pnpm test:native --summarize` rerun finished **51/51 tests / 2 successful tasks**, 11m31.652s, exit 0, no cache hits. DB/fencing 5/5 (154.35s tests / 163.52s duration), foundation 46/46 (507.00s tests / 517.65s duration). Image remains `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`. Cleanup verified **12 + 95 owned Docker creations, zero residue**. Log `/tmp/task228-native-final.log`, Turbo summary `.turbo/runs/3KFTbUd3Yl7IqjGAnUprIzPgjSo.json`. No test was unselected and no assertion, retry, clock or scheduling change was made. The final aggregate gate is therefore green; the earlier control-stream stall and historical DirectoryBackup deadline triggers remain unexplained. Operator acceptance preceded this result, but no native gate waiver is needed for the final tested state.

Final documentation and whitespace checks passed after queue/parent/acceptance reconciliation. No additional deterministic run is needed for those documentation-only edits; the final code is the same code that passed the 1,033-test check and this 51-test native aggregate.
