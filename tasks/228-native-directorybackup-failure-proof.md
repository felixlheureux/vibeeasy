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
