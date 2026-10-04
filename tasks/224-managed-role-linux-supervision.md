# Task 224 — Simplify Managed dev/semantic Roles with Linux Service Primitives

**Priority:** P0  
**Parent:** [222](222-sandbox-runtime-simplification.md)  
**Depends on:** [223](223-foreground-exec-linux-timeout.md)

## Task-size gate — must pass before implementation

One outcome:

```text
replace the large custom managed-role supervisor mechanics
with a smaller setsid/flock/file-state design based on Cloudflare's supported pattern,
while retaining VibeEasy's stronger role identity/fencing and bounded logs
```

Do not change ProjectCoordinator, semantic protocol or public role/log behavior.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Inspect:

```text
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/native-process.ts
apps/platform/src/sandbox/native-io.ts
apps/platform/sandbox-native/process-supervisor.mjs
apps/platform/sandbox-native/process-identity.mjs
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/code-intelligence.ts
apps/platform/Dockerfile
tasks/198-sandbox-managed-role-restart.md
tasks/199-sandbox-native-cancellation-lifetime.md
tasks/213-development-process-lifecycle-convergence.md
```

Current supervisor owns:

```text
flock
launch records
spawn
sets/process groups
/proc stat/cmdline identity
/proc-wide group enumeration
TERM/KILL
rolling logs
exit records
start/inspect/stop modes
```

## B. Known-good supported pattern

Cloudflare's current background-server pattern uses:

```text
setsid
pid file
container boot ID
kill -0
negative process-group signals
bounded wait
files for status/output
```

VibeEasy must retain stronger identity:

```text
role token
physical Project generation
container boot ID
/proc/<pid>/stat starttime
expected role/controlled argv/cwd
```

Tini remains PID 1/subreaper for orphan zombie reaping.

## C. State, race and retry model

Reject stale role records when:

```text
boot ID differs
same-boot PID starttime differs
Project generation differs
role token differs
controlled command identity differs
live record is malformed/unverifiable
```

Normal exit may converge when a matching process disappears or is a zombie and the owned process group is gone.

Start/stop transitions are serialized by a stable flock path outside disposable role state.

DO eviction with live container must re-observe and reuse the same role.

Physical container replacement must invalidate old role files through boot ID/generation.

## D. Trust/data boundary

dev/semantic role argv are VibeEasy-controlled.

Role stdout/stderr are untrusted data and remain bounded/private except through the existing workspace.logs projection.

Do not emit raw /proc/cmdline or customer/tool output into telemetry.

## E. External guarantees vs observations

Verify:

```text
setsid
flock --close
negative-PGID kill
/proc boot_id
/proc pid stat starttime/zombie state
Tini -s subreaper behavior
Cloudflare background-server guidance
```

Official sources:

```text
https://developers.cloudflare.com/sandbox/commands/run-a-server-in-the-background/
https://github.com/krallin/tini
Linux proc/kill/flock documentation
```

## F. Configuration ownership

Keep the existing role readiness deadlines, cleanup grace, ports and log/output bounds.

No new operator knobs.

## G. Applicable rules

```text
role ownership uncertain
→ fail closed; never signal an unproven process

role exited
→ next valid start may replace it

logs
→ bounded rolling storage, never unbounded disk growth

Project fencing
→ token/generation semantics unchanged
```

---

## Goal

Reduce long-lived dev/semantic process supervision to a small image-owned Linux service mechanism while preserving role identity, safe restart, bounded logs and fail-closed ownership.

## Preferred architecture

A role directory may contain:

```text
identity.json
pid
boot_id
starttime
stdout.tail
stderr.tail
truncated
exit.json
```

Exact filenames may differ.

Mechanics:

```text
start
→ flock stable role lock
→ inspect existing identity
→ setsid controlled role runner/command
→ atomically publish identity

inspect
→ validate token/generation
→ compare boot_id
→ compare process starttime
→ observe running/exited
→ no /proc-wide process-tree scan

stop
→ validate exact identity
→ TERM negative process group
→ bounded wait
→ KILL group if needed
→ verify group absence
→ retire role state under lock
```

A small runner may remain solely for bounded rolling stdout/stderr and exact exit metadata.

## Scope

### Expected to change

```text
apps/platform/sandbox-native/process-supervisor.mjs
apps/platform/sandbox-native/process-identity.mjs
possibly small role-control/role-runner modules
apps/platform/src/sandbox/native-process.ts
apps/platform/src/sandbox/project-sandbox.ts
managed-role tests
```

### May change

```text
Dockerfile if an approved standard utility is genuinely missing
docs/code-architecture.md
docs/testing.md
```

### Do not change

```text
ProjectCoordinator
workspace.exec foreground path
MCP/REST contracts
semantic protocol
checkpoint application orchestration
```

---

# Engineering proof obligations

Prove:

```text
concurrent start
→ one owned role

DO eviction
→ fresh DO observes/reuses same live role

normal exit between observations
→ converges to exited

same-boot PID reuse
→ rejected via starttime

old-container state
→ rejected via boot ID

stale generation/token
→ rejected

TERM-clean role
→ group settles

TERM-ignoring role
→ KILL after grace

unproven identity
→ no signal

long-running role
→ bounded logs

exited/failed role
→ next valid start creates replacement
```

---

# Implementation playbook

## Milestone 1 — identity/control primitives

Implement/test:

```text
boot ID
starttime
token/generation
flock
process-group existence/stop
```

Remove /proc-wide member enumeration from normal role lifecycle.

## Milestone 2 — start + minimal bounded runner

Use setsid for a dedicated process group.

Retain only the minimal wrapper needed for:

```text
rolling bounded output
exit metadata
controlled argv/cwd
```

Do not duplicate Tini's init/subreaper role.

## Milestone 3 — migrate startRole/inspectRole/stopRole/roleLogs

Delete obsolete IPC/launch/tree-scan paths once regressions pass.

If the design still requires a large generic supervisor after this, stop and report. Do not add s6 automatically.

---

# Failure / recovery cases

```text
start response lost after process begins
runner exits before identity publication
lock holder dies
stale boot record
same-boot PID reuse
TERM ignored
log write failure
runner exits while process group remains
```

Every failure must either reconcile from role state or fail closed without signaling an unproven process.

# Tests

Re-run Task-198/199 races plus native aggregate.

Then run focused real-development startup/semantic/checkpoint lifecycle smoke because this replaces the mechanism Task 213 proved.

# Documentation impact

Document the boundary:

```text
Tini/Linux
→ generic process mechanics

VibeEasy
→ role identity, Project fencing and certainty
```

# Acceptance criteria

- [ ] normal role lifecycle no longer enumerates /proc process trees;
- [ ] Tini remains zombie/subreaper owner;
- [ ] roles use dedicated setsid process groups;
- [ ] boot ID + starttime reject stale PID identity;
- [ ] token/generation fencing remains;
- [ ] unproven identity is never signaled;
- [ ] role logs remain bounded;
- [ ] restart/DO eviction/physical replacement regressions pass;
- [ ] focused development lifecycle smoke passes;
- [ ] no s6/supervisord/PM2 dependency is introduced.

# Stop condition

Stop when managed roles are materially smaller and proven.

# Non-goals

```text
no arbitrary background-job product API
no user-daemon supervisor
no process-manager dependency without a future evidence-based task
```

# Completion report

Use the standard template report and include a before/after line/module inventory for the supervisor layer.
