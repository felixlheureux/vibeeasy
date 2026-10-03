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

- [ ] `start` reuses healthy roles and replaces definitely exited/failed roles within one request.
- [ ] Failed-launch and concurrent-start ownership is explicit and cannot create duplicate children.
- [ ] Unknown/corrupt/stale identity is not treated as permission to delete or signal arbitrary processes.
- [ ] Dev and semantic restart journeys pass and return the newly requested identity/settings.
- [ ] Task-197 fencing, source/D1 retention, deadlines and output bounds remain intact.
- [ ] Rebuilt-image native regressions and full deterministic checks pass.

## Stop / report

Report state table, ownership/retirement mechanism, caller changes, restart/failed-launch/concurrency evidence, native image SHA, preserved data and fencing, checks/docs and limitations. Stop before Task 199; neither 194 nor 193 is complete yet.
