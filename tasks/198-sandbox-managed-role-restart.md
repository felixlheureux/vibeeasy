# Task 198 — Recover exited and failed native managed roles

**Priority:** P0 — before Task 193.
**Parent:** [194](194-sandbox-1-review-remediation-gate.md).
**After:** [197](197-sandbox-stale-caller-fencing.md). **Next:** [199](199-sandbox-native-cancellation-lifetime.md).

## Goal / size gate

The next valid dev-server or semantic request restarts a definitely exited/failed role without duplicate live processes or another user retry, while ambiguous ownership is preserved for safe inspection. One process-role lifecycle correction in the existing supervisor and its callers; no general process-manager service.

## Reviewed defect and exact owners

At `ad5feaa`, supervisor `start` sees an existing role directory and returns `inspect(dir)` even if the role is exited. `ProjectSandbox.startRole` checks generation/cwd/command but does not ensure a running replacement was created. Semantic `existing()` hides exited roles; `ready()` requests a new generation argument, receives the old exited command and throws before its cleanup block. A launch failure may also leave a directory without a valid record.

Read current parent/template/architecture/testing rules and the Task-197 fence contract. Inspect:

- `apps/platform/sandbox-native/process-supervisor.mjs` — role paths, start/inspect/stop, record and supervisor identity, IPC launch acknowledgement, log cleanup.
- `apps/platform/src/sandbox/native-process.ts` — `roleRecord` validation.
- `sandbox/project-sandbox.ts` — `startRole`, `inspectRole`, `stopRole`, physical generation.
- `sandbox/processes.ts` — `findDevServerProcess`, `startDevServer`, readiness and cleanup.
- `sandbox/code-intelligence.ts` — `existing`, `ready`, settings/semantic generation and health.
- Corresponding unit tests and `apps/platform/tests/runtime/native/io.runtime.test.ts` / native role tests.

Preserve the narrow `dev` and `semantic` roles. Keep actual running-role health/generation validation; do not fabricate ready status to avoid a restart.

## Locked role state model

| Observed state | Required action |
| --- | --- |
| Matching live role in current physical generation | Reuse; do not spawn a duplicate |
| Definitely exited role and no surviving owned process group | Retire only that role's stale metadata/log state, then start the requested replacement |
| Known launch failure with no admitted child/supervisor remaining | Recover its owned reservation and retry the valid new launch |
| A concurrent start still owns a live launch reservation | Wait/observe within the original deadline; do not race another launch |
| Missing/corrupt record, PID reuse, unexpected surviving group or uncertain launch | Explicit unknown/unavailable outcome; do not erase ownership or kill an arbitrary PID |
| Physical generation or lease changed | Reject stale request/record; do not touch the new generation's role |

Guest records are untrusted observations, not lease authority. Validate role/generation/token and process identity against actual runtime facts. PID existence alone is not identity. Empty logs, missing record and stale directory age do not prove a child never started.

## Milestone 1 — Make start convergent at its authoritative owner

Implement the state table in the existing supervisor/DO role boundary. The start operation must arbitrate two concurrent starts and stale-record retirement; do not spread incompatible cleanup rules among dev and semantic callers.

For a proven exited role, retire only the owned role metadata after verifying no live owned group remains, then create one new launch record/token and acknowledge the new running process. A failed `mkdir` is not by itself success or proof that a process exists.

For interrupted initial launch, retain enough bounded identity/state to distinguish an in-progress supervisor from a proven failed reservation. Do not wait for `record.json` until the entire deadline on every future request when the owner is known gone. Conversely, do not blindly delete a directory with unknown ownership. Ensure native cancellation or IPC failure cannot leave an unowned child that a later request duplicates.

Verify `ProjectSandbox.startRole` rejects an exited return as successful startup and validates the newly requested command/settings/generation. Preserve Task-197 fencing through retire/spawn/stop and its cleanup path. No destructive full-container recovery for an ordinary exited role.

## Milestone 2 — Integrate callers and adversarial tests

Make dev and semantic callers use the same convergent start behavior. Semantic generation/health must refer to the newly returned process, not an old record. Cover errors from `startRole` itself as well as readiness, without turning an uncertain startup into a blind stop-and-retry. Cleanup uses only the role invocation it owns and never receives a fresh deadline after expiration.

Required tests at the actual native/image boundary:

1. Start a healthy semantic sidecar, terminate it, then issue the next semantic request. One new role starts; diagnostics/outline succeeds and later source read/exec still works. No manual reset or second user request.
2. Equivalent dev-server exit → next ensure/start completes and serves the application on the canonical port.
3. Failed launch (e.g. missing executable) → corrected launch succeeds after safe owned-reservation recovery. Include failure before and after IPC acknowledgement.
4. Two simultaneous starts with the same valid intent produce one live role. A healthy role is reused without changing its token or spawning another supervisor.
5. Exited old semantic command versus a new settings/generation request produces a new correct role, not an old-command mismatch loop.
6. Corrupt/no-record residue, reused PID/start identity, surviving process group and physical-generation change remain explicit and do not authorize arbitrary deletion/signaling.
7. Role stop/start cleanup from stale ownership cannot kill the replacement role; unsaved Project source and local D1 are unchanged.

Use native process state/health and bounded event polling, not arbitrary sleeps. Local unit tests may inject transitions; the real native suite must demonstrate restart and descendant ownership. Clean only created role/process fixtures; no Test1 or shared cloud reset.

## Scope / non-goals

Expected changes: supervisor role lifecycle, role validation/DO start and necessary dev/semantic call-site handling, with focused tests. Preserve output bounds, process-group termination, image toolchain, private semantic port and readiness semantics. No extra daemon, broad process registry, default model changes, public API rename or polling framework. If a new implementation constant is needed, use the existing configuration/local owner and original deadline.

## Verification / acceptance

Rebuild the custom native image when the supervisor changes; a test against yesterday's image is not proof. Run focused process/code-intelligence tests, documented native Docker/workerd tests, `corepack pnpm check`, `corepack pnpm eval:ax`, and `git diff --check`.

- [x] `start` reuses healthy roles and replaces definitely exited/failed roles within one request.
- [x] Failed-launch and concurrent-start ownership is explicit and cannot create duplicate children.
- [x] Unknown/corrupt/stale identity is not treated as permission to delete or signal arbitrary processes.
- [x] Dev and semantic restart journeys pass and return the newly requested identity/settings.
- [x] Task-197 fencing, source/D1 retention, deadlines and output bounds remain intact.
- [x] Rebuilt-image native regressions and full deterministic checks pass.

## Stop / report

Report state table, ownership/retirement mechanism, caller changes, restart/failed-launch/concurrency evidence, native image SHA, preserved data and fencing, checks/docs and limitations. Stop before Task 199; neither 194 nor 193 is complete yet.

## Implementation evidence

Authoritative path: existing IDE/workspace and semantic services → lease-admitted `ProjectSandbox` → `supervisedJson` → image-owned supervisor. No second process service, public API change, schema reset or rollout was introduced. PostgreSQL/ProjectCoordinator remains lease authority; guest records are bounded process observations. Documentation impact: `docs/architecture.md` and `docs/testing.md`.

Start/stop serialization uses the image's existing util-linux `flock`, with a stable lock inode outside the retired role directory and `--close` so detached supervisors cannot retain the lock. The lock is scoped to physical generation and dev/semantic role; waiting and protected mutations keep the original absolute deadline. Role-path admission also checks the physical-generation marker. This lock arbitrates native role lifecycle; it does not replace the Project lease/admitted-effect fence.

| Observation | Implemented disposition |
| --- | --- |
| Live matching supervisor/token/birth and child identity | Reuse; DO also requires running state and exact requested role/generation/cwd/argv. |
| Exited supervisor, no reused child identity, no surviving group | Retire only role metadata/logs under the lock; acknowledge one replacement. |
| Explicit spawn error, supervisor definitely gone | Retire the failed reservation and launch the corrected intent. |
| Live launch identity without application record | Observe within the original deadline; no competing child admission. |
| Missing/corrupt identity, reused birth, surviving group, uncertain interrupted launch | Fail explicitly; preserve metadata and processes. |
| Stale lease or generation | Existing receiver admission and generation checks reject the continuation. |

The supervisor atomically publishes its own launch identity before spawning application code. Only Node's explicit spawn-error path publishes a failed reservation. IPC loss after record publication leaves the supervisor owning its process/group and a discoverable record; it does not discard ownership or automatically retry. Supervisor rediscovery validates exact trailing script/mode/config arguments, including token/role/generation and command, plus Linux start identity. Docker's amd64 emulation was observed to insert Node arguments before the script; fixed-index argument matching was therefore corrected to exact trailing arguments. PID existence alone is not used as identity.

Dev and semantic callers map errors from `startRole` itself to unknown without blindly stopping an unacknowledged process. Readiness failure and semantic settings replacement stop only the returned/observed token. Checkpoint quiescence similarly stops the role it observed. Native token admission prevents stale cleanup from signaling a replacement. All cleanup uses the original deadline. Missing records do not imply no admitted child. Hostile root/runtime-tool tampering remains the existing Task-114 isolation limitation.

Research: pinned Sandbox package/shim 1.0.0, Node image 24.21.0 and installed native Container/ExecProcess types were inspected. Current [Cloudflare Sandbox docs](https://developers.cloudflare.com/sandbox/) redirect the former preview process page to the current 1.0/native model. Local preview/stable skill text still describes older package/API distinctions, so no obsolete API was copied. [Node child-process documentation](https://nodejs.org/api/child_process.html) and [util-linux flock documentation](https://man7.org/linux/man-pages/man1/flock.1.html) informed spawn-error, IPC and lock ownership; actual image tests remain the behavioral proof. No provider upgrade or new operational knob was added.

Verification and final disposition are recorded below. Task 199 remains separate; neither this task nor its checks closes 194, 200 or 193.

## Verification / pending acceptance

Implementation is finished; this task remains open for its required final native semantic/starter acceptance. No acceptance assertion, timeout, registry check, migration, cancellation or readiness rule was weakened. Do not advance 193 or mark 194 complete.

- Focused process/semantic/workspace/checkpoint-quiescence tests: **57 passed**. This includes next semantic request after an exited record, generation replacement, unacknowledged launch preservation and observed-token cleanup.
- AX evaluation: **13/13 passed**.
- Native image rebuilt from current supervisor: `sha256:9582454985e88b8401ee2dae8e01931316c18a3586a9b609971d9a6c263bc8e4`; package/shim 1.0.0, Node 24.21.0, pnpm 12.5.1. Baseline source commit: `46e7a0ba986d3ad3f91702828a011bcfd181d6eb`; changes remain an uncommitted working-tree diff.
- Latest aggregate native run: **25/27 passed**, six files, 234.54 seconds. Passing cases include concurrent exited dev replacement on port 5173, healthy reuse, pre-acknowledgement spawn error, post-acknowledgement exit, child birth mismatch, malformed/missing record preservation, surviving group, stale generation, stale-token cleanup, retained unsaved source/local-D1-root bytes, and the existing receiver/lease/PostgreSQL/bounds/network regressions.
- That aggregate failed **before role startup** at the semantic fixture's unchanged TypeScript install (unknown exit -1) and the starter fixture's first local D1 migration (`command_completion_unknown`). An earlier intermediate rebuilt-image aggregate passed the primitive semantic exit/restart journey but failed file-I/O deadline and D1 migration checks (24/26 passed). This is not final-image semantic acceptance.
- The unchanged two failing setup steps also failed in isolation: **2 failed**, 15 intentionally unselected tests, 90.63 seconds. Replacing only the supervisor with the exact pre-task file in a scoped comparison image reproduced both failures: **2 failed**, 15 intentionally unselected tests, 88.14 seconds. The final image tag was restored afterward. This proves these observed setup failures predate the role changes; it does not establish their historical root cause or a fix.
- The semantic fixture now calls the actual `CloudflareCodeIntelligenceRuntime.outline` after application exit, using the already-initialized real checkout/TypeScript/bridge/native receiver and substituting only Git/source preparation. The starter fixture retains its real pnpm/Vite/Wrangler/D1 path and additionally checks dev restart, the retained D1 row and unsaved source. Their final end-to-end acceptance remains pending because the setup steps fail. The stronger semantic fixture is typechecked; no final native success is claimed for it.
- Independent lint (existing warnings only), docs, configuration scan, Sandbox parity and `git diff --check`: passed. The full default check initially caught the intentional cleanup-token assertion change and then its formatting; both were corrected. Final default-check outcome is appended below.

Task 200 already owns migration-era runner/resource reliability; these failures remain evidence for that owner. Task 199 owns native cancellation lifetime and has not been implemented here. Do not bypass these failures with timeout inflation, another installer, mocked D1/semantic results or full-container recovery. Retained-role/source/database assertions remain in the checked-in suite. All created process/role fixtures were destroyed by their owned fixture cleanup; no shared cloud resource, Test1, PostgreSQL schema reset, deployment or namespace retirement was performed.

## Final acceptance resolved during Task 199

The prior setup-failure evidence above is preserved. After the Task-199 cancellation changes, the actual full rebuilt-image native suite passed **28/28 tests across seven files** in 288.45 seconds, including the strengthened semantic outline/restart and complete starter/D1/dev restart journeys. The default repository check and all 13 AX scenarios also passed; exact source/image/runtime and Task-199 final checks are recorded in [Task 199](199-sandbox-native-cancellation-lifetime.md). This completes the previously pending Task-198 acceptance. It does not establish that late cancellation caused the earlier setup failures or Test1. Task 200 still owns repeated-run reliability, and Tasks 194/193 remain open.
