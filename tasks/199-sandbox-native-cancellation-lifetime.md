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

- [ ] Confirmed native exit immediately disables all later cancellation forwarding to that process.
- [ ] Output/cleanup still has the original finite deadline and byte bounds after process exit.
- [ ] Live timeouts preserve remote termination/unknown-outcome/fencing, not just local rejection.
- [ ] Native launch, immediate exit, exit rejection and file-pin/Files paths handle the lifecycle races safely.
- [ ] No leaked timer/listener/monitor prevents inactivity or produces late DO errors.
- [ ] Controlled race tests and real native evidence pass; full parent-194 closeout is reported separately.

## Stop / report

Report process-versus-operation ownership, all audited direct exec/Files paths, race tests, real native behavior, resource cleanup, exact runtime/image/SHA, full checks and remaining provider limits. Close parent 194 only if every child's evidence and the aggregate gate pass. Task 193 then becomes next; this task performs no cutover or namespace deletion.
