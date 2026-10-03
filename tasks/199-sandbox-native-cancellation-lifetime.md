# Task 199 — Stop native process cancellation after exit

**Priority:** P0 — final review-remediation child before Task 193.
**Parent:** [194](194-sandbox-1-review-remediation-gate.md).
**After:** [198](198-sandbox-managed-role-restart.md).

## Goal / task-size gate

An operation deadline must never signal a native process whose exit has already been confirmed, while still bounding live-process execution and output/cleanup. One signal/resource-lifetime correction across the existing native helpers; no new timeout framework or SDK upgrade.

## Defect and current provider contract

At reviewed commit `ad5feaa`, `supervisedJson` passes the enclosing deadline's signal into `container.exec` and awaits stdout, stderr and `exitCode` together. The timer remains armed until all three finish. If exit resolves first but a stream remains pending, the deadline can abort the already-exited native process.

Recheck current official documentation and the exact installed runtime before coding:

- https://developers.cloudflare.com/containers/api/durable-object-container/
- https://developers.cloudflare.com/sandbox/sdk/migrate/commands/

Cloudflare documents a native hazard when an abort or kill reaches a process after exit. Treat that warning as an implementation constraint, not evidence that it caused Test1. Record the current supported cancellation API and pinned runtime behavior. Do not rely on a catch around a local promise to contain a provider-internal DO error.

## Read / starting map

Read parent 194, current task/testing/configuration rules and preceding remediation reports. Inspect:

- `apps/platform/src/sandbox/native-process.ts` — `supervisedJson`, `withNativeDeadline`.
- `sandbox/native-files.ts` — Files exec wrapper, `pinnedSource`, read/write/rename cleanup.
- `sandbox/project-sandbox.ts` — readiness probe, direct `container.exec` calls, other deadline wrappers.
- `sandbox/native-io.ts` — bounded stream collection and limits.
- `apps/platform/sandbox-native/process-supervisor.mjs`, `file-pin.mjs` — distinguish native launch-helper exit from managed guest role/group lifetime.
- `apps/platform/tests/runtime/native/io.runtime.test.ts`, native lifecycle tests and relevant helper unit tests.

Search every direct native exec/signal/kill and every Files/shim invocation. Do not assume `supervisedJson` is the only caller.

## Required lifetime model

```text
Original absolute operation deadline
  |-- native execution cancellation, only while that process is live
  |-- bounded output/validation/cleanup, possibly still pending after exit
```

- Attach process-exit observation immediately when its native handle becomes available. On confirmed exit, synchronously deactivate/remove forwarding to that process's abort controller and clean its process timer/listeners.
- Keep the enclosing operation deadline alive until outstanding stream/validation work settles. Clearing all deadlines when exit resolves would trade a DO failure for unbounded output waiting.
- On an outer timeout after exit, cancel/close readers and return the correct timeout/unknown result without aborting or killing the exited native handle.
- On timeout while still live, use the documented safe cancellation path and existing remote group-supervision/settlement model. Never manufacture completed status after an abort.
- Failed/rejected exit observation is uncertainty, not proof of exit zero. Preserve its cause and Task-195/197 settlement/fencing.
- Handle an already-aborted parent, abort during native launch, launch rejection, immediate process exit and simultaneous exit/deadline without duplicate signals or leaked listeners.

One small helper at the existing native execution owner is appropriate if it eliminates real duplication. Do not add a global cancellation registry, permanent monitor, unbounded `waitUntil`, extra keepalive or fresh per-phase deadline.

## Milestone 1 — Correct cancellation ownership

Separate the operation signal from the signal that can kill a specific native process. Forward cancellation only while that native handle remains valid/live; detach on confirmed exit even when another awaited branch still holds an output pipe. Record why cleanup ordering covers the immediate-exit and launch-pending races.

Audit the Files wrapper and file-pin path too. Each shim may own a native process whose output stream outlives exit. Apply the same lifetime rule at the actual exec seam or verify the pinned package already enforces it; do not remove cancellation support wholesale from Files operations.

A file-pin helper intentionally remains alive while descriptors are used. Its stdin, writer, reader and exit wait must all remain bounded by the original operation budget. Early helper exit, response parse failure, stream overflow and cleanup failure cannot leave an unbounded `finally` or mask the initiating error. A background dev/semantic role's lifetime is separate from the finite native process used to launch/inspect it.

Preserve producer-side stdout/stderr limits and concurrent draining. Do not call `output()` after consuming streams or buffer an unbounded body just to simplify cancellation. Keep error categories/correlation safe and no raw guest content in logs.

## Milestone 2 — Exit/stream race regressions and native proof

Required focused tests with controlled promises/barriers:

1. `exitCode` resolves, stdout remains pending, outer deadline expires: bounded rejection/cleanup, zero post-exit abort/kill on the native handle.
2. Repeat with pending stderr and with both streams pending; also exercise byte-limit failure after exit.
3. Deadline expires while process is live: cancellation reaches only live owned work, original budget is preserved, uncertainty/termination is reported accurately.
4. Immediate exit before ordinary setup completes; pre-aborted signal; native exec rejects; exit observation rejects; exit and abort occur at the same scheduling boundary. No unhandled rejection, late signal or leaked timer/listener.
5. File-pin exits before a source operation/cleanup finishes: no late native signal, no unbounded stdin/exit wait, no false successful write. Normal descriptor-pinned atomic reads/writes stay correct.
6. Normal success closes timers/listeners and allows native DO eviction/inactivity. No permanent wait introduced by the fix.

Add a real local workerd/Docker regression for native exit preceding pipe completion, plus an actual live timeout with group cleanup. Fault cases are owned and bounded; native observation absence is not a fabricated provider guarantee. A pure fake proves signal sequencing but does not replace native behavior evidence.

After this child passes, run parent 194's integrated closeout: rebuilt image, all five regression groups, full deterministic checks, AX and affected native/browser journeys. Record exact SHA/image and remaining cloud-only evidence. Do not run deployment as part of this child.

## Scope / prohibited shortcuts

Change native process/file helper ownership and the direct call sites that need it, plus tests and durable active documentation. No timeout increases, global error swallowing, disabled cancellation, generic retries, replacement supervisor daemon, SDK downgrade or Test1 reset. Preserve Tasks 195–198's semantics as the code is integrated.

## Verification / acceptance

Run focused native helper/file/process tests, documented actual native suite with the rebuilt image when guest code changed, `corepack pnpm check`, `corepack pnpm eval:ax`, `corepack pnpm sandbox:check` and `git diff --check`.

- [x] Confirmed native exit immediately disables all later cancellation forwarding to that process.
- [x] Output/cleanup still has the original finite deadline and byte bounds after process exit.
- [x] Live timeouts preserve remote termination/unknown-outcome/fencing, not just local rejection.
- [x] Native launch, immediate exit, exit rejection and file-pin/Files paths handle the lifecycle races safely.
- [x] No leaked timer/listener/monitor prevents inactivity or produces late DO errors.
- [x] Controlled race tests and real native evidence pass; full parent-194 closeout is reported separately.

## Stop / report

Report process-versus-operation ownership, all audited direct exec/Files paths, race tests, real native behavior, resource cleanup, exact runtime/image/SHA, full checks and remaining provider limits. Close parent 194 only if every child's evidence and the aggregate gate pass. Task 193 then becomes next; this task performs no cutover or namespace deletion.

## Implementation and research evidence

Authoritative path reused: existing IDE/runtime services → lease-admitted `ProjectSandbox` → native supervisor/Files/file-pin/readiness exec. `native-exec.ts` is the single native process cancellation owner; it does not add a process registry, service or coordination authority. PostgreSQL/ProjectCoordinator and the Task-197 receiver/effect records remain the lease/settlement truth. Guest bytes and process metadata remain untrusted observations. No public schema, provider version, guest supervisor, image input, timeout or resource quota changed. Docs impact: `docs/architecture.md` and `docs/testing.md`.

The exec seam listens during launch and observes `exitCode` before exposing the handle. Confirmed exit immediately detaches forwarding; the handle supplied to Files also guards its explicit cleanup `kill`. Rejected exit observation keeps the original rejected promise/cause and disables unsafe signalling of an unknown lifetime; it never becomes exit zero. A live abort/kill is forwarded at most once. Launch rejection removes its listener, and a pre-aborted operation never starts a native process. The operation deadline continues to bound concurrent pipe draining and validation after exit. Stream overflow/failure cancels sibling drains without signalling an exited handle. Normal success removes timers/listeners. Managed role groups retain the existing remote supervision and Task-195/197 unknown-outcome fences.

All production direct native exec paths were audited and migrated: finite supervisor launch/inspect/run/stop, every Files shim through `nativeFiles`, descriptor file-pin and the output-free readiness probe. The native exec seam is now the only production `container.exec`/process `kill` owner. Preview/semantic HTTP cancellation and physical container recovery are separate boundaries and retain their existing owners.

File-pin metadata parsing, source work, stdin close and exit wait share the original deadline. A valid descriptor pin cannot be used after observed early exit; a proven ENOENT read can still return absent after helper exit. The source continuation remains tracked in the existing native admission even if the local wait rejects. Cleanup cancels/releases the reader and bounds writer close/abort and exit observation; a stalled cleanup cannot replace an earlier source/protocol error. There is no new per-phase budget and an interrupted write is never acknowledged or replayed automatically.

Research checked against pinned Sandbox/Files/shim 1.0.0, Wrangler 4.136.2, workerd 1.20260921.1, Miniflare 5.20260921.0-alpha, compatibility date 2026-09-21 and Node 24.21.0:

- [Durable Object Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) documents `exec`'s AbortController signal, independent exit/output lifetime, lack of a built-in timeout and the uncaught-error hazard of abort/kill after exit. Its recommended mechanism is to detach forwarding once exit is observed. The task assumption remains valid; this change uses that mechanism without SDK upgrade.
- [Change command calls](https://developers.cloudflare.com/sandbox/sdk/migrate/commands/) and [Changes in Sandbox SDK 1.0](https://developers.cloudflare.com/sandbox/sdk/migrate/changes-in-1-0/) confirm native container ownership and application-owned lifetime/retry policy. Local Sandbox skills still describe the former preview/stable API distinction; the actual pinned package/types and current official docs were used instead of copying obsolete APIs.
- Installed `dist/index.mjs` was inspected: `AbortMonitor` stops following the caller at session settlement, while `ShimSession.terminate` can explicitly kill on parser/pipe failure. Neither alone shields an exit that precedes exchange completion. Both signal forwarding and explicit kill therefore need the guarded native seam. Generated `ExecProcess` types confirm the supported API; no `output()` call follows pipe consumption.

The first native retained-descriptor probe failed its observation assertion: exposed native pipes closed at parent exit rather than remaining pending. A second probe waiting for exit before draining nonempty output reached its deadline before confirming exit. The final fixture starts both drains concurrently and holds their EOF processing at an explicit consumer barrier over actual native stdout/stderr. It confirms real exit before deadline expiry, zero forwarded abort/kill afterward, and another Files exchange on the same DO. This is owned local fault injection, not a claim that workerd naturally retains guest pipes or that Test1's historical failure is reproduced. The barrier is released in `finally`; owned Docker fixtures are cleaned by the existing stable-identity runner.

Final verification and parent-gate disposition are recorded below.

## Verification and disposition

- Focused native exec/Files/process/admission/semantic tests: **53 passed**, including 16 controlled lifetime regressions.
- Full default `corepack pnpm check`: passed with ordinary workspace/file concurrency. The first sandboxed attempt failed Docker/local-runtime access; the authorized run passed. A final check after the last test additions is recorded below.
- `corepack pnpm eval:ax`: **13/13 passed**; no public tool or approval contract changed.
- Full actual native suite on the rebuilt image: **28/28 passed**, seven files, 288.45 seconds. This includes Tasks 195–198's source preservation, unknown outcomes, stale caller fences, exited/failed roles, complete starter/D1 and semantic journeys, native inactivity, Git egress and authenticated HMR. The missing Task-198 semantic/starter acceptance is resolved; earlier failures remain historical evidence, not an inferred causal diagnosis.
- The final cancellation fixture was then strengthened with an actual live native `sleep` deadline and bounded exit inspection, without command replay. That focused native run passed: **1/1**, 15.37 seconds. It forwards one live abort, suppresses post-exit cleanup kill and preserves unknown timeout outcome. The suite's existing remote supervisor tests separately prove owned group TERM/KILL settlement.
- Initial owned native attempts failed only the deliberately strict observation assertions described above; neither is counted as a pass. The final EOF-barrier assertion preserves actual exit and no-late-signal requirements. No timeout, readiness or registry assertion was weakened.
- Typecheck, docs, Sandbox parity and `git diff --check`: passed. Generated runtime types remained unchanged.

Exact tested source: baseline `4d336e3ba8503af10cc00449efe64b0badc64c24` plus this uncommitted Task-199 diff. No guest code changed. The image was nevertheless rebuilt from the current tree for the integrated gate: image ID/manifest list `sha256:39ee1b28219841e393064169d08616cdea2dc0abe748bfafbe7b13b1481458b9`, linux/amd64 manifest `sha256:4e88257c5c9712a7f9da4c95443e17308017d6850932d02ce6658e6e53308e3c`, config `sha256:b2407345e281f17d000d48cf371f2c94924f6d61f7b125b628106c9d8777b7e8`. Earlier focused native I/O passed 16/16 using the unchanged Task-198 image `sha256:9582454985e88b8401ee2dae8e01931316c18a3586a9b609971d9a6c263bc8e4`; the final aggregate and cancellation runs used the rebuilt image.

Task 199 is complete. Parent 194 remains open: its single combined same-Project F1–F5 journey has not been executed as one fixture, and the migration reliability proof belongs to Task 200. The native aggregate covers those regression groups in their existing owned fixtures; it is not that combined journey or five clean default runs. Next executable work is Task 200, followed by parent closeout and Task 193. No deployment, PostgreSQL reset, shared namespace deletion, Test1 reset or cloud-only recovery acceptance was performed. Auth/dashboard HTTP contracts were unchanged; the aggregate native HMR and default dashboard suites passed, but a separate Auth/dashboard browser rerun was not performed.

Final default `corepack pnpm check` after all code and regression-test additions: **passed**, exit 0, with **974 reported tests** (including 463 Platform unit tests), dashboard production build, actual starter live-D1 and all architecture/lint/docs/config/Sandbox checks. Existing lint warnings remain unchanged. Final documentation-only evidence updates were additionally checked with `docs:check` and `git diff --check`.
