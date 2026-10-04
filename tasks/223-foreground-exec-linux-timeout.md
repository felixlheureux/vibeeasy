# Task 223 — Simplify Foreground workspace.exec with Container.exec + GNU timeout

**Priority:** P0  
**Parent:** [222](222-sandbox-runtime-simplification.md)  
**Depends on:** [213](213-development-process-lifecycle-convergence.md)

## Task-size gate — must pass before implementation

One mergeable outcome only:

```text
replace the foreground mode of the custom Node process supervisor
with Container.exec plus standard Linux timeout/process-group mechanics
while preserving VibeEasy's output bounds and certainty model
```

Before coding verify:

```text
[ ] managed dev/semantic roles are untouched
[ ] public workspace.exec schema is unchanged
[ ] no retry semantics change
[ ] no new subprocess npm dependency
[ ] <=3 milestones
```

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Inspect and record the exact current path:

```text
workspace.exec MCP/REST
→ HeadlessIdeService.exec
→ WorkspaceRuntime.exec
→ SandboxIo.runCommand
→ ProjectSandbox.runCommand
→ native-process.supervisedJson("foreground")
→ process-supervisor.mjs
```

Starting files:

```text
apps/platform/src/ide/service.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/native-process.ts
apps/platform/src/sandbox/native-exec.ts
apps/platform/src/sandbox/native-io.ts
apps/platform/sandbox-native/process-supervisor.mjs
apps/platform/src/sandbox/native-exec.test.ts
apps/platform/tests/runtime/native/cancellation.runtime.test.ts
```

## B. Known-good repository/platform pattern

Reuse:

```text
Container.exec native process handle
execNative late-abort shielding from Task 199
OperationDeadline
QuotaPolicy.maxOutputBytes
ProjectCoordinator durable-effect admission
Cloudflare documented GNU timeout --kill-after pattern
```

Do not add Execa, tree-kill, pidtree or another child-process abstraction.

## C. State, race and retry model

Preserve the current public certainty contract:

```text
not_started
→ command definitely did not launch

completed
→ exit observed and relevant output streams settled within the original operation deadline

unknown
→ launch/transport/deadline/output settlement cannot prove the command completed
```

workspace.exec is not exactly-once.

A timeout wrapper exit code alone is not sufficient proof of why the process exited. The implementation must distinguish VibeEasy timeout intervention from a user program naturally returning a timeout-like exit code, or conservatively classify the ambiguous case.

Never turn exit code 0 into success when execution_outcome is unknown.

## D. Trust/data boundary

```text
argv/cwd/env
→ validated internal control data

stdout/stderr
→ untrusted customer output
→ bounded while consumed
→ never parsed as control
→ never attached to telemetry
```

No shell-string concatenation of caller argv.

## E. External guarantees vs observations

Before coding verify against the exact built image:

```text
coreutils timeout version
timeout --kill-after semantics
negative/process-group signal behavior
Container.exec exitCode/streams/signal behavior
```

Official sources:

```text
https://developers.cloudflare.com/containers/guides/execute-commands/
installed GNU coreutils timeout documentation/version
```

Record exact version and implementation consequence.

## F. Configuration ownership

Reuse existing owners:

```text
RuntimeConfig.workspace.commandTimeoutMs
OperationDeadline
QuotaPolicy.workspace.maxOutputBytes
GROUP_CLEANUP_MS or its single canonical renamed replacement
```

Do not create a parallel timeout/grace/output configuration.

## G. Applicable repository rules

```text
bounded output
→ producing/draining path, not unbounded collection then slicing

unknown mutation
→ inspect-first, never blind replay

provider boundary
→ native process objects remain inside ProjectSandbox
```

---

## Goal

Remove the custom foreground process-supervisor path while preserving or strengthening workspace.exec completion, timeout, descendant cleanup, bounded output and uncertainty semantics.

## Scope

### Expected to change

```text
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/native-process.ts
apps/platform/src/sandbox/native-exec.ts
apps/platform/src/sandbox/native-io.ts
apps/platform/sandbox-native/process-supervisor.mjs
focused unit/native tests
```

### May change if required

```text
apps/platform/src/sandbox/processes.ts
docs/code-architecture.md
docs/testing.md
```

### Do not change

```text
startRole/stopRole/inspectRole
dev/semantic role state
checkpoint orchestration
ProjectCoordinator semantics
public workspace.exec contract
```

---

# Engineering proof obligations

Prove:

```text
simple command
→ exact exit/output and completed

large output
→ memory/output remains bounded while pipe settlement remains truthful

deadline exceeded
→ process group receives TERM then KILL after bounded grace
→ never false-success

ordinary descendants
→ same-group children terminate with command

escaped setsid descendant
→ unresolved work/pipes cannot be certified completed

natural user exit 124/137 or other timeout-like code
→ tested and classified truthfully

late AbortSignal after process exit
→ cannot signal exited/reused process

transport/deadline loss during settlement
→ unknown, no automatic replay
```

---

# Implementation playbook

## Milestone 1 — direct bounded foreground runner

Replace the foreground supervisor mode with a narrow ProjectSandbox helper around Container.exec and GNU timeout.

Conceptually:

```text
timeout --signal=TERM --kill-after=<grace> <duration> <argv...>
```

Use argv array APIs only.

A very small image-owned marker/helper is permitted only if required to distinguish timeout intervention from natural user exit codes. It must not implement generic process-tree enumeration or persistent role state.

### Validate before continuing

Focused tests for:

```text
normal exit
nonzero exit
natural 124/137
deadline timeout
TERM ignored → KILL
child process
```

## Milestone 2 — bounded stream settlement

Drain stdout/stderr concurrently.

Retain at most the public byte budget while continuing to consume/discard overflow where needed for process settlement.

Preserve UTF-8-safe truncation.

If streams remain unresolved after process exit and deadline exhaustion, classify unknown.

### Validate before continuing

Reuse Task-199 late-cancellation regressions and add overflow/held-pipe cases.

## Milestone 3 — delete obsolete foreground supervisor code

Remove only the foreground branch from process-supervisor and obsolete tests/helpers.

Do not modify managed role behavior owned by Task 224.

---

# Cross-cutting implementation rules

```text
- no shell interpolation
- no raw process.env
- no new retry library
- no process enumeration library
- original absolute deadline remains authoritative
- customer output stays private/untrusted
```

# Failure / recovery cases

```text
launch definitely fails
launch outcome unknown
TERM ignored
KILL required
output pipe retained by descendant
output exceeds bound
deadline during drain
late cancellation after exit
```

# Tests

Run focused unit/native tests, then:

```bash
corepack pnpm test:native
corepack pnpm check
```

A skipped native test is not a pass.

# Documentation impact

Update architecture/testing only if the implemented runtime boundary changes durably.

Document that Linux owns generic timeout/process-group termination while VibeEasy owns operation certainty and bounds.

# Acceptance criteria

- [ ] foreground process-supervisor mode is removed;
- [ ] workspace.exec uses Container.exec + standard Linux timeout mechanics;
- [ ] user argv never passes through shell interpolation;
- [ ] output remains bounded while produced/drained;
- [ ] unknown/completed semantics are not weakened;
- [ ] natural timeout-like exit codes are tested truthfully;
- [ ] late cancellation cannot signal an exited process;
- [ ] no Execa/tree-kill/pidtree dependency is introduced;
- [ ] native aggregate and full repository check pass.

# Stop condition

Stop when foreground execution is simplified and proven. Do not touch managed roles.

# Non-goals

```text
no dev/semantic role rewrite
no generic background-job API
no interactive terminal work
no retry-policy changes
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
Removed custom supervisor code:
GNU timeout/coreutils version:
Timeout classification:
Output-bound model:
Escaped-child behavior:
```
