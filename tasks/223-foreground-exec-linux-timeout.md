# Task 223 — Simplify Foreground workspace.exec Without Weakening Descendant Settlement

**Priority:** P0  
**Parent:** [222](222-sandbox-runtime-simplification.md)  
**Depends on:** [213](213-development-process-lifecycle-convergence.md)

## Task-size gate — must pass before implementation

One mergeable outcome only:

```text
replace the foreground mode of the large general-purpose process supervisor
with the smallest mechanism that preserves descendant settlement, bounded output
and VibeEasy's certainty model; use Container.exec/GNU timeout only where the
pinned runtime proves their semantics are sufficient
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
existing native descendant/pipe regressions
```

Important upstream limitation:

```text
Container.exec exitCode
→ may resolve while descendants continue

Cloudflare output()
→ documented to wait until descendant-held output streams close

GNU timeout
→ sends TERM/KILL to its process group when its timer expires
→ if monitored parent exits normally first, timeout returns that status
→ it does not itself prove that surviving descendants are gone

setsid descendant
→ may leave timeout's process group entirely
```

Therefore GNU timeout is a mechanism, not VibeEasy's completion oracle.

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
Container.exec exitCode behavior
manual stdout/stderr stream closure behavior
process.output() behavior on descendants
same-group child after parent exits
detached setsid child retaining inherited pipes
AbortSignal behavior before and after root exit
```

Official Cloudflare documentation currently states:

```text
- exitCode can resolve while child processes continue
- output() waits until processes holding inherited output streams exit
- timeout stops a process group when its time limit fires
- descendants that move to another group/session can escape that timeout group
```

Official sources:

```text
https://developers.cloudflare.com/containers/guides/execute-commands/
https://www.gnu.org/software/coreutils/manual/html_node/timeout-invocation.html
installed GNU coreutils timeout documentation/version
```

Documented behavior and the pinned native runtime are separate evidence.
If the pinned runtime disagrees with current docs, preserve the native regression and code to the observed pinned contract while reporting the discrepancy.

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

Remove foreground execution from the large general-purpose supervisor while preserving the current stronger workspace.exec guarantee: surviving same-group descendants are settled, detached descendants that retain work/output cannot be false-certified complete, output remains bounded, and unknown outcomes stay unknown.

A small dedicated image-owned foreground runner is explicitly allowed when the direct Container.exec/GNU-timeout path cannot prove these invariants.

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

## Milestone 1 — pin the exact provider/process contract before replacement

Add or run a real native matrix against the exact rebuilt image:

```text
A. root exits, no descendants
B. root exits, same-group child remains and inherits stdout/stderr
C. root exits, same-group child does not inherit output
D. root exits, detached setsid child inherits stdout/stderr
E. timeout fires while same-group child is alive
F. child ignores TERM and requires KILL
```

For each record independently:

```text
root exitCode timing
manual stdout EOF timing
manual stderr EOF timing
process.output() completion timing on a separate equivalent run
child/group liveness
deadline/AbortSignal effect
```

This milestone is a design gate.

**Gate decision:**

```text
If direct Container.exec + timeout can prove every current VibeEasy completion invariant
→ use the direct path.

Otherwise
→ keep a dedicated minimal foreground settlement runner inside the image.
```

Do not weaken tests to force the direct path.

## Milestone 2 — implement the smallest correct foreground mechanism

### Preferred direct path, only if Milestone 1 proves it

Use Container.exec + GNU timeout and bounded stream draining.

### Allowed minimal-runner path

If direct provider streams cannot serve as a trustworthy settlement oracle, extract a small foreground-only runner from the existing supervisor.

Its responsibilities are limited to:

```text
spawn caller argv without shell interpolation
place the command in one owned process group/session
track exact root exit
settle surviving same-group descendants after root exit
TERM then KILL within the original deadline
retain bounded stdout/stderr while continuing to drain
observe guest-side pipe closure
treat escaped/detached descendants retaining pipes as unknown
report an explicit timeout/intervention bit separate from user exit code
```

It must NOT own:

```text
persistent role records
dev/semantic roles
Project generation state
Git/source state
DO coordination
general process registry
provider retries
```

Prefer negative-PGID liveness/signalling over /proc-wide process enumeration when it preserves the zombie/ownership guarantees.

Preserve UTF-8-safe truncation and the original deadline.

### Validate before continuing

Reuse the exact native regressions already covering:

```text
same-group child ignoring SIGTERM after parent exit
detached descendant retaining pipes → unknown
zombie-only descendants
natural nonzero root
late abort after exit
output overflow
```

## Milestone 3 — isolate/delete general foreground supervisor complexity

The final code must make foreground execution independent of the managed-role supervisor.

If a minimal foreground runner remains, give it a narrow foreground-only file/module and contract.

Delete:

```text
shared/general supervisor branches no longer needed by foreground execution
foreground access to managed-role state
obsolete foreground process-tree machinery
obsolete tests replaced by stronger provider/native regressions
```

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

- [ ] foreground execution no longer depends on the large general-purpose managed-role supervisor;
- [ ] exact pinned Container.exec/output/descendant behavior is recorded by real native tests;
- [ ] GNU timeout is used only for guarantees it actually provides;
- [ ] direct Container.exec is used only if it proves the full completion contract; otherwise a minimal foreground-only settlement runner is retained;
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
Remaining foreground runner and why:
Pinned Container.exec stream/output evidence:
GNU timeout/coreutils version:
Timeout classification:
Same-group descendant behavior:
Escaped-child behavior:
Output-bound model:
```
