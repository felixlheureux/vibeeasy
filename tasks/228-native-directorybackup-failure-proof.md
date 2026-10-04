# Task 228 — Resolve native DirectoryBackup failure-proof regressions

**Priority:** P0. **Status:** Queued. **Relationship:** narrow follow-up to completed source-durability parent [214](214-r2-source-durability-github-removal.md); prerequisite for final [193](193-sandbox-1-cutover-recovery-acceptance.md) acceptance. Completed Tasks 211–221 and their historical evidence remain closed; do not reopen them.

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

- [ ] All four failures have an evidence-based cause/disposition; aggregate and unchanged isolated results remain recorded.
- [ ] Existing integrity/rejection/reconciliation tests pass through actual native compute and R2; earlier ready backups survive rejected captures.
- [ ] Timed-out/injected work and cleanup retain exact ownership; no stale callback or prefix-wide cleanup races with later tests.
- [ ] Full native and deterministic gates pass; image/source identity and receipt-owned cleanup are reported.
- [ ] Update `docs/testing.md` if fixture lifetime/ownership changes; relevant architecture/configuration docs only if production semantics/limits change. Report docs impact explicitly.
- [ ] Task 193 remains open until its final acceptance is reconciled; no completed-task reopening, waived assertion or historical Test1 cause claim.

Stop after this narrow outcome. Report authoritative owner, root-cause evidence, correction, exact tests/image, remaining provider limits, cleanup and docs impact. A focused pass alone cannot close the native aggregate gate.
